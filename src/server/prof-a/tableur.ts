import "server-only";
import { inflateRawSync } from "node:zlib";

// Lecture d'une liste d'élèves : texte collé, .csv ou .xlsx. Aucune bibliothèque : on ne lit que les textes de la première feuille.
// Bornes : 700 Ko reçus, 200 entrées, 5 Mo décompressés par entrée, 500 lignes, 30 colonnes. Ni macro, ni DOCTYPE, ni formule.

export const TAILLE_MAX = 700 * 1024;
const [ENTREES_MAX, DECOMPRESSE_MAX, LIGNES_MAX, COLONNES_MAX] = [200, 5 * 1024 * 1024, 500, 30];
export type RefusFichier = "taille" | "macros" | "colonne" | "vide" | "illisible";
export type Lignes = string[][];
export class FichierRefuse extends Error {
  constructor(readonly raison: RefusFichier) {
    super(raison);
  }
}

const estZip = (b: Buffer) => b.length > 4 && b.readUInt32LE(0) === 0x04034b50;

export function lireFichier(contenu: Buffer): Lignes {
  if (contenu.length > TAILLE_MAX) throw new FichierRefuse("taille");
  if (estZip(contenu)) return lireXlsx(contenu);
  // Vieux .xls (OLE) ou binaire quelconque : un texte ne contient pas d'octet nul, sauf en UTF-16.
  if (contenu.length > 1 && contenu[0] === 0xff && contenu[1] === 0xfe) return lireCsv(new TextDecoder("utf-16le").decode(contenu));
  if (contenu.includes(0)) throw new FichierRefuse("illisible");
  try {
    return lireCsv(new TextDecoder("utf-8", { fatal: true }).decode(contenu));
  } catch (e) {
    if (e instanceof FichierRefuse) throw e;
    // Excel, en français, enregistre encore les .csv en Windows-1252.
    return lireCsv(new TextDecoder("windows-1252").decode(contenu));
  }
}

export function lireCsv(brut: string): Lignes {
  const texte = brut.replace(/^\uFEFF/, "").replace(/^sep=.\r?\n/i, "");
  const premiere = texte.split(/\r?\n/, 1)[0] ?? "";
  const separateur = [";", "\t", ","].map((s) => [s, premiere.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const lignes: Lignes = [];
  let ligne: string[] = [];
  let champ = "";
  let entreGuillemets = false;
  const finLigne = () => {
    ligne.push(champ);
    lignes.push(ligne.slice(0, COLONNES_MAX).map((c) => c.trim()));
    ligne = [];
    champ = "";
  };
  for (let i = 0; i < texte.length && lignes.length < LIGNES_MAX; i++) {
    const c = texte[i]!;
    if (entreGuillemets) {
      if (c !== '"') champ += c;
      else if (texte[i + 1] === '"') {
        champ += '"';
        i++;
      } else entreGuillemets = false;
    } else if (c === '"' && champ.trim() === "") {
      champ = "";
      entreGuillemets = true;
    } else if (c === separateur) {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      finLigne();
    } else champ += c;
  }
  if ((champ || ligne.length) && lignes.length < LIGNES_MAX) finLigne();
  return lignes;
}

// ---------------------------------------------------------------- .xlsx

interface Entree {
  methode: number;
  debut: number;
  taille: number;
}
function sommaire(b: Buffer): Map<string, Entree> {
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i--)
    if (b.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  if (fin < 0) throw new FichierRefuse("illisible");
  const nombre = b.readUInt16LE(fin + 10);
  if (nombre > ENTREES_MAX) throw new FichierRefuse("taille");
  const entrees = new Map<string, Entree>();
  let p = b.readUInt32LE(fin + 16);
  for (let n = 0; n < nombre; n++) {
    if (b.readUInt32LE(p) !== 0x02014b50) throw new FichierRefuse("illisible");
    const [chiffre, methode, taille, nom, extra, note, debut] = [b.readUInt16LE(p + 8) & 1, b.readUInt16LE(p + 10), b.readUInt32LE(p + 20), b.readUInt16LE(p + 28), b.readUInt16LE(p + 30), b.readUInt16LE(p + 32), b.readUInt32LE(p + 42)];
    if (chiffre) throw new FichierRefuse("illisible");
    entrees.set(b.toString("utf8", p + 46, p + 46 + nom).replace(/^\//, ""), { methode, debut, taille });
    p += 46 + nom + extra + note;
  }
  return entrees;
}
function extraire(b: Buffer, e: Entree): string {
  if (b.readUInt32LE(e.debut) !== 0x04034b50) throw new FichierRefuse("illisible");
  const debut = e.debut + 30 + b.readUInt16LE(e.debut + 26) + b.readUInt16LE(e.debut + 28);
  const morceau = b.subarray(debut, debut + e.taille);
  if (e.methode !== 0 && e.methode !== 8) throw new FichierRefuse("illisible");
  const xml = (e.methode === 8 ? inflateRawSync(morceau, { maxOutputLength: DECOMPRESSE_MAX }) : morceau).toString("utf8");
  // Une feuille d'Excel n'en contient jamais.
  if (/<!(?:DOCTYPE|ENTITY)/i.test(xml)) throw new FichierRefuse("illisible");
  return xml;
}

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decoder = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, hexa: string | undefined, nombre: string | undefined, nom: string | undefined) => {
    if (nom) return ENTITES[nom.toLowerCase()] ?? "";
    const n = hexa ? parseInt(hexa, 16) : Number(nombre);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
// Des découpes et non des expressions à rallonge : le temps reste proportionnel à la taille du fichier.
/** Contenu des balises `nom`, sans leurs préfixes d'espace de noms. */
function balises(xml: string, nom: string, max = Infinity): { attributs: string; contenu: string }[] {
  const trouve: { attributs: string; contenu: string }[] = [];
  let i = 0;
  while (trouve.length < max) {
    i = xml.indexOf(`<${nom}`, i);
    if (i < 0) break;
    const suite = xml[i + nom.length + 1];
    if (suite !== ">" && suite !== "/" && suite !== " " && suite !== "\n" && suite !== "\r" && suite !== "\t") {
      i += nom.length + 1;
      continue;
    }
    const f = xml.indexOf(">", i);
    if (f < 0) break;
    const attributs = xml.slice(i + nom.length + 1, f);
    if (attributs.endsWith("/")) {
      trouve.push({ attributs, contenu: "" });
      i = f + 1;
      continue;
    }
    const fin = xml.indexOf(`</${nom}>`, f);
    if (fin < 0) break;
    trouve.push({ attributs, contenu: xml.slice(f + 1, fin) });
    i = fin + nom.length + 3;
  }
  return trouve;
}
const attribut = (a: string, nom: string) => new RegExp(`(?:^|\\s)${nom}="([^"]{0,200})"`).exec(a)?.[1];
/** Le texte visible, sans la prononciation (`rPh`). */
const texteDe = (xml: string) => {
  const sans = xml.includes("<rPh") ? xml.split("<rPh").map((m, i) => (i === 0 ? m : (m.split("</rPh>")[1] ?? ""))).join("") : xml;
  return decoder(balises(sans, "t").map((b) => b.contenu).join(""));
};
const colonne = (ref: string | undefined) => {
  const lettres = /^[A-Z]{1,3}/.exec(ref ?? "")?.[0];
  return lettres ? [...lettres].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : -1;
};

export function lireXlsx(b: Buffer): Lignes {
  try {
    const entrees = sommaire(b);
    if ([...entrees.keys()].some((n) => /vbaProject|macrosheets/i.test(n))) throw new FichierRefuse("macros");
    const lire = (nom: string) => {
      const e = entrees.get(nom);
      return e ? extraire(b, e) : null;
    };
    const classeur = lire("xl/workbook.xml");
    const liens = lire("xl/_rels/workbook.xml.rels");
    if (!classeur || !liens) throw new FichierRefuse("illisible");
    const lien = attribut(balises(classeur, "sheet", 1)[0]?.attributs ?? "", "r:id");
    const cible = attribut(balises(liens, "Relationship").find((r) => attribut(r.attributs, "Id") === lien)?.attributs ?? "", "Target");
    const feuille = cible ? lire(cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`) : null;
    if (feuille === null) throw new FichierRefuse("illisible");
    const partages = balises(lire("xl/sharedStrings.xml") ?? "", "si").map((s) => texteDe(s.contenu));
    return balises(feuille, "row", LIGNES_MAX).map((r) => {
      const ligne: string[] = [];
      balises(r.contenu, "c", COLONNES_MAX).forEach((c, i) => {
        const n = colonne(attribut(c.attributs, "r"));
        const type = attribut(c.attributs, "t");
        const v = balises(c.contenu, "v", 1)[0]?.contenu ?? "";
        const rang = n < 0 ? i : n;
        if (rang < COLONNES_MAX) ligne[rang] = (type === "s" ? (partages[Number(v)] ?? "") : type === "inlineStr" ? texteDe(c.contenu) : decoder(v)).trim();
      });
      return Array.from(ligne, (x) => x ?? "");
    });
  } catch (e) {
    if (e instanceof FichierRefuse) throw e;
    if (e instanceof Error && "code" in e && e.code === "ERR_BUFFER_TOO_LARGE") throw new FichierRefuse("taille");
    throw new FichierRefuse("illisible");
  }
}

// ---------------------------------------------------------------- Des lignes aux élèves

export interface EleveLu {
  ligne: number;
  prenom: string;
  initiale: string;
  annee: number | null;
}
const PRENOM = /^\p{L}[\p{L}\p{M}'’ -]{0,39}$/u;
const INITIALE = /^\p{L}[\p{L}\p{M}]{0,2}\.$/u;
export const prenomValide = (s: string) => PRENOM.test(s);
export const initialeValide = (s: string) => s === "" || INITIALE.test(s);
const majuscule = (s: string) => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);
/** « bergeron », « B », « Pe. » : seulement ce qui distingue. Un nom complet est réduit à sa première lettre. */
export function reduire(nom: string): string {
  const s = nom.trim().replace(/^[^\p{L}]+/u, "");
  if (!s) return "";
  const court = /^(\p{L}[\p{L}\p{M}]{0,2})\.$/u.exec(s) ?? /^(\p{L}\p{M}*)$/u.exec(s);
  return `${majuscule((court?.[1] ?? /^\p{L}\p{M}*/u.exec(s)![0]).normalize("NFC"))}.`;
}

/** « Aïcha B. », « Marie-Ève Tremblay » : le dernier mot devient une initiale, le nom n'est jamais gardé. */
export function lireListe(texte: string): EleveLu[] {
  return texte.split(/\r?\n/).slice(0, LIGNES_MAX).flatMap((brut, i) => {
    const mots = brut.normalize("NFC").replace(/^\s*(?:\d{1,3}[.)]\s*|[-•*]\s+)/, "").split(/[\s,;]+/).filter(Boolean);
    if (!mots.length) return [];
    const dernier = mots.length > 1 ? mots.pop()! : "";
    return [{ ligne: i + 1, prenom: majuscule(mots.join(" ")), initiale: reduire(dernier), annee: null }];
  });
}

const cle = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z]/g, "");
const est = (...noms: string[]) => (s: string) => noms.includes(cle(s));

/** Cherche la ligne de titres « Prénom », puis « Initiale », « Nom » et « Année » s'ils existent. */
export function lireTableau(lignes: Lignes): EleveLu[] {
  const titres = lignes.slice(0, 20).findIndex((l) => l.some(est("prenom", "prenoms", "firstname")));
  if (titres < 0) throw new FichierRefuse("colonne");
  const colonnes = lignes[titres]!;
  const [prenom, initiale, nom, annee] = [est("prenom", "prenoms", "firstname"), est("initiale", "initiales", "initial"), est("nom", "nomdefamille", "lastname"), est("annee", "niveau", "degre", "grade")].map((f) => colonnes.findIndex(f)) as [number, number, number, number];
  const eleves = lignes.slice(titres + 1).flatMap((l, i) => {
    const case_ = (n: number) => (n < 0 ? "" : (l[n] ?? "").normalize("NFC").trim());
    if (!case_(prenom) && !case_(nom) && !case_(initiale)) return [];
    const a = Number(/[1-6]/.exec(case_(annee))?.[0] ?? 0);
    // Une seule colonne : « Aïcha B. » peut y être écrit en entier.
    const seul = initiale < 0 && nom < 0 ? lireListe(case_(prenom).replace(/\n/g, " "))[0] : undefined;
    return [{ ligne: titres + 2 + i, prenom: majuscule(seul?.prenom ?? case_(prenom)), initiale: seul?.initiale ?? reduire(case_(initiale) || case_(nom)), annee: a || null }];
  });
  if (!eleves.length) throw new FichierRefuse("vide");
  return eleves;
}
