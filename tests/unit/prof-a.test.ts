import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { aToronto, derniereSemaine, echeance, jourIso, lireDate, ouverture, periode } from "@/i18n/dates-prof";
import { apresDeuxPoints } from "@/i18n/deux-points";
import { FichierRefuse, lireFichier, lireListe, lireTableau, reduire, TAILLE_MAX } from "@/server/prof-a/liste";

const ICI = new Date("2026-12-30T04:00:00Z"); // 29 décembre, 23 h à Toronto

describe("dates de l'enseignant", () => {
  it.each([
    ["4 janvier 2027", "2027-01-04T13:00:00.000Z"],
    ["8 janvier, 16 h 30", "2027-01-08T21:30:00.000Z"],
    ["vendredi 8 janvier 2027, 16 h", "2027-01-08T21:00:00.000Z"],
    ["1er février", "2027-02-01T13:00:00.000Z"],
    ["2027-07-01 9:15", "2027-07-01T13:15:00.000Z"],
    ["8/1/2027", "2027-01-08T13:00:00.000Z"],
  ])("lit « %s »", (texte, attendu) => expect(lireDate(texte, ICI, { h: 8 })?.toISOString()).toBe(attendu));
  it.each(["", "demain", "31 février 2027", "8 jan 25 h", "ma 4", "2027-13-01", "8 janvier 2027 <script>"])("refuse « %s »", (texte) => expect(lireDate(texte, ICI, { h: 8 })).toBeNull());
  it("reste juste le jour où l'heure change", () => {
    expect(aToronto("2027-03-14", 8).toISOString()).toBe("2027-03-14T12:00:00.000Z");
    expect(aToronto("2027-11-07", 8).toISOString()).toBe("2027-11-07T13:00:00.000Z");
  });
  it("compte les jours à Toronto, pas en temps universel", () => {
    expect(jourIso(ICI)).toBe("2026-12-29");
    expect(derniereSemaine(ICI)).toEqual({ debut: "2026-12-21", fin: "2026-12-27" });
    expect(periode("2026-12-28", "2027-01-03")).toEqual({ du: "28 décembre", au: "3 janvier" });
    expect(echeance(aToronto("2027-01-01", 16), ICI)).toBe("Vendredi, 16 h");
    expect(ouverture(aToronto("2027-01-04", 8), ICI)).toBe("lundi matin");
  });
});

describe("titre après deux-points", () => {
  it("ne change qu'un article", () => {
    expect(apresDeuxPoints("Les parties de l'arbre")).toBe("les parties de l'arbre");
    expect(apresDeuxPoints("Québec en hiver")).toBe("Québec en hiver");
    expect(apresDeuxPoints("Lecture libre")).toBe("Lecture libre");
  });
});

/** Un .xlsx minimal, écrit à la main. */
function zip(fichiers: Record<string, string>): Buffer {
  const [locaux, centraux]: [Buffer[], Buffer[]] = [[], []];
  let debut = 0;
  for (const [nom, texte] of Object.entries(fichiers)) {
    const [n, brut] = [Buffer.from(nom), Buffer.from(texte)];
    const d = deflateRawSync(brut);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0);
    l.writeUInt16LE(8, 8);
    l.writeUInt32LE(d.length, 18);
    l.writeUInt32LE(brut.length, 22);
    l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(d.length, 20);
    c.writeUInt32LE(brut.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(debut, 42);
    locaux.push(l, n, d);
    centraux.push(c, n);
    debut += 30 + n.length + d.length;
  }
  const central = Buffer.concat(centraux);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(Object.keys(fichiers).length, 8);
  fin.writeUInt16LE(Object.keys(fichiers).length, 10);
  fin.writeUInt32LE(central.length, 12);
  fin.writeUInt32LE(debut, 16);
  return Buffer.concat([...locaux, central, fin]);
}
const classeur = (feuille: string, plus: Record<string, string> = {}) =>
  zip({
    "xl/workbook.xml": '<workbook><sheets><sheet name="F" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>Prénom</t></si><si><r><t>Aï</t></r><r><t>cha</t></r></si></sst>",
    "xl/worksheets/sheet1.xml": feuille,
    ...plus,
  });
const raison = (f: () => unknown) => {
  try {
    f();
    return "accepté";
  } catch (e) {
    return e instanceof FichierRefuse ? e.raison : String(e);
  }
};

describe("fichier d'élèves", () => {
  it("réduit toujours un nom de famille à une initiale", () => {
    expect(reduire("Bergeron")).toBe("B.");
    expect(reduire("élie")).toBe("É.");
    expect(reduire("Pe.")).toBe("Pe.");
    expect(lireListe("1. aïcha Bergeron\n\n- Marie-Ève T.\nNoé").map((e) => [e.prenom, e.initiale])).toEqual([["Aïcha", "B."], ["Marie-Ève", "T."], ["Noé", ""]]);
  });
  it("lit un .csv, avec point-virgule, guillemets et accents de Windows", () => {
    expect(lireFichier(Buffer.from('Prénom;Nom\r\n"Zoé ""Z""";Roy')).map((l) => l.cellules)).toEqual([["Prénom", "Nom"], ['Zoé "Z"', "Roy"]]);
    const l = lireTableau(lireFichier(Buffer.from("Pr\xe9nom,Nom,Ann\xe9e\nZo\xe9,Roy,4e", "latin1")));
    expect(l).toEqual([{ ligne: 2, prenom: "Zoé", initiale: "R.", annee: 4 }]);
  });
  it("lit un .xlsx", () => {
    const b = classeur('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Nom</t></is></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2" t="inlineStr"><is><t>B&amp;eacute;</t></is></c></row></sheetData></worksheet>');
    expect(lireTableau(lireFichier(b))).toEqual([{ ligne: 2, prenom: "Aïcha", initiale: "B.", annee: null }]);
  });
  it("refuse macros, entités, bombe, binaire, fichier trop gros ou sans colonne", () => {
    expect(raison(() => lireFichier(classeur("<worksheet/>", { "xl/vbaProject.bin": "x" })))).toBe("macros");
    expect(raison(() => lireFichier(classeur('<!DOCTYPE x [<!ENTITY a "b">]><worksheet/>')))).toBe("illisible");
    expect(raison(() => lireFichier(classeur(" ".repeat(6 * 1024 * 1024))))).toBe("taille");
    expect(raison(() => lireFichier(Buffer.from([0x50, 0x4b, 3, 4, 0, 0, 0])))).toBe("illisible");
    expect(raison(() => lireFichier(Buffer.from([0xd0, 0xcf, 0, 0, 1])))).toBe("illisible");
    expect(raison(() => lireFichier(Buffer.alloc(TAILLE_MAX + 1, 65)))).toBe("taille");
    expect(raison(() => lireFichier(Buffer.from(`Prénom\n${"Zoé\n".repeat(501)}`)))).toBe("taille");
    expect(raison(() => lireTableau(lireFichier(Buffer.from("a;b\nc;d"))))).toBe("colonne");
    expect(raison(() => lireTableau(lireFichier(Buffer.from("Prénom;Nom"))))).toBe("vide");
  });
});
