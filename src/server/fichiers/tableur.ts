import "server-only";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

// Le seul endroit qui lit ou écrit un tableau Excel (.xlsx) ou CSV. Aucune dépendance : `xlsx` (SheetJS) n'est plus publié sur npm,
// `exceljs` n'est plus maintenu, et on ne lit qu'un tableau simple. Une archive est ouverte avec `node:zlib`, limites comprises.
// Rien n'est exécuté : ni formule, ni macro, ni lien externe, ni entité XML.

export const FICHIER_MAX = 3_000_000;
const ENTREES_MAX = 200;
const DECOMPRESSE_MAX = 30_000_000;
export const LIGNES_MAX = 5000;
const COLONNES_MAX = 40;
const CELLULE_MAX = 200;

export type RefusFichier = "format" | "trop_gros" | "trop_de_lignes" | "macros" | "illisible" | "vide";
/** `numero` : la ligne du fichier, telle que la personne la voit dans Excel. */
export interface LigneLue {
  numero: number;
  cellules: string[];
}
export type FichierLu = { ok: true; lignes: LigneLue[] } | { ok: false; raison: RefusFichier };

class Refus extends Error {
  constructor(readonly raison: RefusFichier) {
    super(raison);
  }
}

/** Des bornes plus basses que celles du lecteur, pour une petite liste. */
export interface Bornes {
  octets?: number;
  decompresse?: number;
  lignes?: number;
}
/** Le type vient du contenu. Le nom du fichier ne compte pas. */
export function lireTableur(octets: Buffer, bornes: Bornes = {}): FichierLu {
  const b = { octets: Math.min(FICHIER_MAX, bornes.octets ?? FICHIER_MAX), decompresse: Math.min(DECOMPRESSE_MAX, bornes.decompresse ?? DECOMPRESSE_MAX), lignes: Math.min(LIGNES_MAX, bornes.lignes ?? LIGNES_MAX) };
  try {
    if (octets.length > b.octets) throw new Refus("trop_gros");
    const lignes = (octets.subarray(0, 4).equals(Buffer.from("PK\x03\x04", "latin1")) ? lireXlsx(octets, b) : lireCsv(octets, b)).map((l) => ({ ...l, cellules: l.cellules.map(nettoyer) })).filter((l) => l.cellules.some(Boolean));
    if (!lignes.length) throw new Refus("vide");
    return { ok: true, lignes };
  } catch (e) {
    return { ok: false, raison: e instanceof Refus ? e.raison : "illisible" };
  }
}
const nettoyer = (s: string) => s.normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, CELLULE_MAX);
const ajouterLigne = (lignes: LigneLue[], l: LigneLue, max: number) => {
  if (lignes.length >= max + 1) throw new Refus("trop_de_lignes");
  lignes.push(l);
};

// ---------------------------------------------------------------- CSV

function lireCsv(octets: Buffer, bornes: Required<Bornes>): LigneLue[] {
  // « Texte Unicode » d'Excel. Le texte relu passe ensuite par le même chemin.
  if (octets[0] === 0xff && octets[1] === 0xfe) return lireCsv(Buffer.from(new TextDecoder("utf-16le").decode(octets), "utf8"), bornes);
  // Ancien .xls, PDF, image : un octet nul ne se trouve jamais dans un CSV.
  if (octets.includes(0) || octets.subarray(0, 5).toString("latin1") === "%PDF-") throw new Refus("format");
  let texte: string;
  try {
    texte = new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    texte = new TextDecoder("windows-1252").decode(octets);
  }
  texte = texte.replace(/^\uFEFF/, "");
  // `sep=;` : une ligne qu'Excel ajoute pour lui-même. Elle compte dans les numéros de ligne.
  const consigne = /^sep=.\r?\n/i.exec(texte)?.[0];
  texte = texte.slice(consigne?.length ?? 0);
  const premiere = texte.slice(0, texte.search(/[\r\n]|$/));
  const separateur = [";", "\t", ","].reduce((a, b) => (premiere.split(b).length > premiere.split(a).length ? b : a));
  const lignes: LigneLue[] = [];
  let cellules: string[] = [];
  let cellule = "";
  let cite = false;
  let numero = consigne ? 2 : 1;
  let debut = numero;
  const finirCellule = () => {
    if (cellules.length < COLONNES_MAX) cellules.push(cellule);
    cellule = "";
  };
  const finirLigne = () => {
    finirCellule();
    ajouterLigne(lignes, { numero: debut, cellules }, bornes.lignes);
    cellules = [];
  };
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]!;
    if (c === "\n") numero++;
    if (cite) {
      if (c !== '"') cellule += c;
      else if (texte[i + 1] === '"') {
        cellule += '"';
        i++;
      } else cite = false;
    } else if (c === '"' && cellule.trim() === "") {
      cellule = "";
      cite = true;
    }
    else if (c === separateur) finirCellule();
    else if (c === "\n" || (c === "\r" && texte[i + 1] !== "\n")) {
      finirLigne();
      debut = numero;
    } else if (c !== "\r") cellule += c;
  }
  if (cellule || cellules.length) finirLigne();
  return lignes;
}

// ---------------------------------------------------------------- Archive

interface Entree {
  methode: number;
  debut: number;
  taille: number;
}
/** Lit la table de l'archive. Refuse le chiffrement, ZIP64 et les archives trop pleines. */
function ouvrirArchive(z: Buffer, decompresse: number): (nom: string) => string | null {
  let fin = -1;
  for (let i = z.length - 22; i >= Math.max(0, z.length - 65_557); i--)
    if (z.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  if (fin < 0) throw new Refus("illisible");
  const nombre = z.readUInt16LE(fin + 10);
  if (nombre > ENTREES_MAX) throw new Refus("trop_gros");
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
  return (nom) => {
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
}

// ---------------------------------------------------------------- XML d'Excel

type Morceau = { genre: "ouvre" | "ferme" | "seul"; nom: string; attributs: string } | { genre: "texte"; texte: string };
/** Parcourt un XML en une passe, sans retour en arrière. Assez pour les fichiers d'Excel. */
function* parcourir(xml: string): Generator<Morceau> {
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
const decoder = (s: string) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (_, h?: string, d?: string, n?: string) => (h ? point(parseInt(h, 16)) : d ? point(Number(d)) : (ENTITES[n!.toLowerCase()] ?? "")));
const attribut = (attributs: string, nom: string) => {
  const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attributs);
  return m ? decoder(m[1] ?? m[2] ?? "") : null;
};
const colonne = (ref: string) => [...(/^[A-Z]{1,3}/.exec(ref)?.[0] ?? "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

function textesPartages(xml: string | null): string[] {
  const textes: string[] = [];
  if (!xml) return textes;
  let [courant, dansT, muet] = ["", false, false];
  for (const m of parcourir(xml)) {
    if (m.genre === "texte") {
      if (dansT && !muet) courant += m.texte;
    } else if (m.nom === "t") dansT = m.genre === "ouvre";
    // `rPh` : prononciation japonaise, à ne pas lire.
    else if (m.nom === "rPh") muet = m.genre === "ouvre";
    else if (m.nom === "si") {
      if (m.genre === "ouvre") courant = "";
      else textes.push(decoder(courant));
    }
  }
  return textes;
}

function premiereFeuille(lire: (nom: string) => string | null): string {
  const classeur = lire("xl/workbook.xml");
  if (!classeur) throw new Refus("format");
  let lien: string | null = null;
  for (const m of parcourir(classeur))
    if (m.genre !== "texte" && m.genre !== "ferme" && m.nom === "sheet" && !/hidden/i.test(attribut(m.attributs, "state") ?? "")) {
      lien = attribut(m.attributs, "id");
      break;
    }
  for (const m of parcourir(lire("xl/_rels/workbook.xml.rels") ?? ""))
    if (m.genre !== "texte" && m.nom === "Relationship" && attribut(m.attributs, "Id") === lien) {
      const cible = attribut(m.attributs, "Target") ?? "";
      const xml = lire(cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`);
      if (xml) return xml;
    }
  throw new Refus("illisible");
}

function lireXlsx(octets: Buffer, bornes: Required<Bornes>): LigneLue[] {
  const lire = ouvrirArchive(octets, bornes.decompresse);
  if (/macroEnabled/i.test(lire("[Content_Types].xml") ?? "")) throw new Refus("macros");
  const feuille = premiereFeuille(lire);
  const partages = textesPartages(lire("xl/sharedStrings.xml"));
  const lignes: LigneLue[] = [];
  let ligne: LigneLue | null = null;
  let [place, type, valeur, lit] = [0, "", "", false];
  for (const m of parcourir(feuille)) {
    if (m.genre === "texte") {
      if (lit) valeur += m.texte;
      continue;
    }
    if (m.nom === "row" && m.genre === "ouvre") {
      ligne = { numero: Number(attribut(m.attributs, "r")) || (lignes.at(-1)?.numero ?? 0) + 1, cellules: [] };
      place = -1;
    } else if (m.nom === "row" && ligne) {
      if (m.genre === "ferme") ajouterLigne(lignes, ligne, bornes.lignes);
      ligne = null;
    } else if (m.nom === "c" && ligne) {
      if (m.genre === "ferme") {
        const texte = type === "s" ? (partages[Number(valeur)] ?? "") : type === "e" ? "" : decoder(valeur);
        if (place >= 0 && place < COLONNES_MAX) {
          while (ligne.cellules.length < place) ligne.cellules.push("");
          ligne.cellules[place] = texte;
        }
      } else {
        const ref = attribut(m.attributs, "r");
        place = ref ? colonne(ref) : place + 1;
        type = attribut(m.attributs, "t") ?? "";
        valeur = "";
      }
    } else if (m.nom === "v" || m.nom === "t") lit = m.genre === "ouvre";
  }
  return lignes;
}

// ---------------------------------------------------------------- Écriture

export interface Feuille {
  nom: string;
  /** La première ligne est l'en-tête. */
  lignes: readonly (readonly (string | number | null)[])[];
}
const xmlSur = (s: string) => s.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const lettre = (i: number): string => (i >= 26 ? lettre(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const TETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = "http://schemas.openxmlformats.org";

/** Un classeur simple. Un texte est écrit comme texte : « =1+1 » reste « =1+1 », jamais une formule. */
export function ecrireXlsx(feuilles: readonly Feuille[]): Buffer {
  const contenu = (f: Feuille) => {
    const largeurs = (f.lignes[0] ?? []).map((_, i) => Math.min(60, Math.max(12, ...f.lignes.slice(0, 200).map((l) => String(l[i] ?? "").length + 2))));
    const rangees = f.lignes.map((l, i) => `<row r="${i + 1}">${l.map((v, j) => (v === null || v === "" ? "" : typeof v === "number" ? `<c r="${lettre(j)}${i + 1}"><v>${v}</v></c>` : `<c r="${lettre(j)}${i + 1}" t="inlineStr"${i === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlSur(v.slice(0, 32_000))}</t></is></c>`)).join("")}</row>`);
    return `${TETE}<worksheet xmlns="${NS}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${largeurs.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rangees.join("")}</sheetData></worksheet>`;
  };
  const fichiers: [string, string][] = [
    ["[Content_Types].xml", `${TETE}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `${TETE}<Relationships xmlns="${NS}/package/2006/relationships"><Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${TETE}<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets>${feuilles.map((f, i) => `<sheet name="${xmlSur(f.nom.replace(/[\\/?*[\]:]/g, " ").slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `${TETE}<Relationships xmlns="${NS}/package/2006/relationships">${feuilles.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${feuilles.length + 1}" Type="${NS}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", `${TETE}<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`],
    ...feuilles.map((f, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, contenu(f)]),
  ];
  return archiver(fichiers.map(([nom, texte]) => ({ nom, octets: Buffer.from(texte, "utf8") })));
}

/** Une archive ZIP. Date fixe : le même contenu donne le même fichier. */
export function archiver(fichiers: readonly { nom: string; octets: Buffer }[]): Buffer {
  const corps: Buffer[] = [];
  const table: Buffer[] = [];
  let place = 0;
  for (const f of fichiers) {
    const nom = Buffer.from(f.nom, "utf8");
    const serre = deflateRawSync(f.octets);
    const commun = Buffer.alloc(26);
    commun.writeUInt16LE(20, 0);
    commun.writeUInt16LE(0x0800, 2);
    commun.writeUInt16LE(8, 4);
    commun.writeUInt16LE(0x21, 8);
    commun.writeUInt32LE(crc32(f.octets), 10);
    commun.writeUInt32LE(serre.length, 14);
    commun.writeUInt32LE(f.octets.length, 18);
    commun.writeUInt16LE(nom.length, 22);
    corps.push(Buffer.from("PK\x03\x04", "latin1"), commun, nom, serre);
    const suite = Buffer.alloc(14);
    suite.writeUInt32LE(place, 10);
    table.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), commun, suite, nom);
    place += 30 + nom.length + serre.length;
  }
  const t = Buffer.concat(table);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(fichiers.length, 8);
  fin.writeUInt16LE(fichiers.length, 10);
  fin.writeUInt32LE(t.length, 12);
  fin.writeUInt32LE(place, 16);
  return Buffer.concat([...corps, t, fin]);
}
export const TYPE_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
