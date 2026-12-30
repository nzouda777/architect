import "server-only";
import { inflateRawSync } from "node:zlib";

// Ouvre une archive ZIP et parcourt son XML, sans dépendance. Partagé par les tableaux Excel et les cours (.docx, .pptx).
// Limites : nombre de fichiers, taille décompressée. Refusés : chiffrement, macros, entités XML.

const ENTREES_MAX = 200;

export type RefusFichier = "format" | "trop_gros" | "trop_de_lignes" | "macros" | "illisible" | "vide";
export class Refus extends Error {
  constructor(readonly raison: RefusFichier) {
    super(raison);
  }
}

// ---------------------------------------------------------------- Archive

interface Entree {
  methode: number;
  debut: number;
  taille: number;
}
/** Lit la table de l'archive. Refuse le chiffrement, ZIP64 et les archives trop pleines. */
export function ouvrirArchive(z: Buffer, decompresse: number, entreesMax = ENTREES_MAX): ((nom: string) => string | null) & { noms: string[] } {
  let fin = -1;
  for (let i = z.length - 22; i >= Math.max(0, z.length - 65_557); i--)
    if (z.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  if (fin < 0) throw new Refus("illisible");
  const nombre = z.readUInt16LE(fin + 10);
  if (nombre > entreesMax) throw new Refus("trop_gros");
  const entrees = new Map<string, Entree>();
  let p = z.readUInt32LE(fin + 16);
  for (let i = 0; i < nombre; i++) {
    if (z.readUInt32LE(p) !== 0x02014b50) throw new Refus("illisible");
    if (z.readUInt16LE(p + 8) & 1) throw new Refus("format");
    const [n, plus, note] = [z.readUInt16LE(p + 28), z.readUInt16LE(p + 30), z.readUInt16LE(p + 32)];
    const nom = z.toString("utf8", p + 46, p + 46 + n).replaceAll("\\", "/").replace(/^\//, "");
    if (/vbaProject|macrosheets/i.test(nom)) throw new Refus("macros");
    entrees.set(nom, { methode: z.readUInt16LE(p + 10), taille: z.readUInt32LE(p + 20), debut: z.readUInt32LE(p + 42) });
    p += 46 + n + plus + note;
  }
  let reste = decompresse;
  const lire = (nom: string): string | null => {
    const e = entrees.get(nom);
    if (!e) return null;
    if (z.readUInt32LE(e.debut) !== 0x04034b50) throw new Refus("illisible");
    const debut = e.debut + 30 + z.readUInt16LE(e.debut + 26) + z.readUInt16LE(e.debut + 28);
    const brut = z.subarray(debut, debut + e.taille);
    let clair: Buffer;
    if (e.methode === 0) clair = brut;
    else if (e.methode === 8) {
      // La taille annoncée peut mentir : la limite porte sur ce qui sort vraiment.
      try {
        clair = inflateRawSync(brut, { maxOutputLength: Math.max(1, reste) });
      } catch (x) {
        throw new Refus(x instanceof RangeError ? "trop_gros" : "illisible");
      }
    } else throw new Refus("format");
    reste -= clair.length;
    if (reste <= 0) throw new Refus("trop_gros");
    const texte = clair.toString("utf8");
    if (/<!(?:DOCTYPE|ENTITY)/i.test(texte)) throw new Refus("format");
    return texte;
  };
  return Object.assign(lire, { noms: [...entrees.keys()] });
}

// ---------------------------------------------------------------- XML

export type Morceau = { genre: "ouvre" | "ferme" | "seul"; nom: string; attributs: string } | { genre: "texte"; texte: string };
/** Parcourt un XML en une passe, sans retour en arrière. Assez pour les fichiers d'Office. */
export function* parcourir(xml: string): Generator<Morceau> {
  let i = 0;
  while (i < xml.length) {
    const o = xml.indexOf("<", i);
    if (o < 0) return;
    if (o > i) yield { genre: "texte", texte: xml.slice(i, o) };
    if (xml.startsWith("<!--", o)) {
      const f = xml.indexOf("-->", o);
      if (f < 0) return;
      i = f + 3;
      continue;
    }
    let f = o + 1;
    for (let guillemet = ""; f < xml.length; f++) {
      const c = xml[f]!;
      if (guillemet) guillemet = c === guillemet ? "" : guillemet;
      else if (c === '"' || c === "'") guillemet = c;
      else if (c === ">") break;
    }
    const brut = xml.slice(o + 1, f);
    i = f + 1;
    if (brut[0] === "?" || brut[0] === "!") continue;
    const ferme = brut[0] === "/";
    const corps = ferme ? brut.slice(1) : brut;
    const coupe = corps.search(/[\s/]/);
    const nom = (coupe < 0 ? corps : corps.slice(0, coupe)).replace(/^.*:/, "");
    yield { genre: ferme ? "ferme" : brut.endsWith("/") ? "seul" : "ouvre", nom, attributs: coupe < 0 ? "" : corps.slice(coupe) };
  }
}
const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const point = (n: number) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");
export const decoder = (s: string) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, h?: string, d?: string, n?: string) => (h ? point(parseInt(h, 16)) : d ? point(Number(d)) : (ENTITES[n!.toLowerCase()] ?? "")));
export const attribut = (attributs: string, nom: string) => {
  const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributs);
  return m ? decoder(m[1] ?? m[2] ?? "") : null;
};
