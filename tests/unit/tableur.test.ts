import { describe, expect, it } from "vitest";
import { archiver, ecrireXlsx, FICHIER_MAX, LIGNES_MAX, lireTableur } from "@/server/fichiers/tableur";

const b = (s: string) => Buffer.from(s, "utf8");
const cellules = (o: Buffer) => {
  const r = lireTableur(o);
  return r.ok ? r.lignes.map((l) => l.cellules) : r.raison;
};
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
/** Un classeur comme ceux d'Excel : textes partagés, cellules sautées. */
const excel = (feuille: string, plus: { nom: string; octets: Buffer }[] = [], partages = "") =>
  archiver([
    { nom: "[Content_Types].xml", octets: b("<Types/>") },
    { nom: "xl/workbook.xml", octets: b(`<x:workbook xmlns:r="r"><x:sheets><x:sheet name="A &gt; B" sheetId="1" r:id="rId7"/></x:sheets></x:workbook>`) },
    { nom: "xl/_rels/workbook.xml.rels", octets: b(`<Relationships><Relationship Id="rId7" Target="worksheets/feuille.xml"/></Relationships>`) },
    { nom: "xl/worksheets/feuille.xml", octets: b(feuille) },
    { nom: "xl/sharedStrings.xml", octets: b(partages) },
    ...plus,
  ]);

describe("CSV", () => {
  it("lit point-virgule, virgule, tabulation, guillemets et accents d'Excel", () => {
    expect(cellules(b('\uFEFFPrénom;Classe\r\n"Zoé ""Z""";"4e; A"\r\n'))).toEqual([["Prénom", "Classe"], ['Zoé "Z"', "4e; A"]]);
    expect(cellules(b("Prénom,Classe\nLéa,4e A"))).toEqual([["Prénom", "Classe"], ["Léa", "4e A"]]);
    expect(cellules(b("Prénom\tClasse\nLéa\t4e A"))).toEqual([["Prénom", "Classe"], ["Léa", "4e A"]]);
    expect(cellules(Buffer.from("Pr\xe9nom;Classe\nL\xe9a;4e A", "latin1"))).toEqual([["Prénom", "Classe"], ["Léa", "4e A"]]);
  });
  it("lit le texte Unicode d'Excel, la ligne « sep= » et un guillemet après une espace", () => {
    expect(cellules(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Prénom\tClasse\r\nLéa\t4e A", "utf16le")]))).toEqual([["Prénom", "Classe"], ["Léa", "4e A"]]);
    expect(lireTableur(b('sep=,\r\nPrénom,Classe\r\nLéa, "4e, A"'))).toEqual({ ok: true, lignes: [{ numero: 2, cellules: ["Prénom", "Classe"] }, { numero: 3, cellules: ["Léa", "4e, A"] }] });
  });
  it("garde le numéro de ligne du fichier, malgré les lignes vides et les retours cités", () => {
    const r = lireTableur(b('a;b\n\n"x\ny";z\nfin;1'));
    expect(r.ok && r.lignes.map((l) => l.numero)).toEqual([1, 3, 5]);
  });
});

describe("Excel", () => {
  it("relit ce qu'il écrit, sans transformer un texte en formule", () => {
    const f = ecrireXlsx([{ nom: "Élèves", lignes: [["Prénom", "Points"], ["=1+1", 12], ["A & <B>", null]] }]);
    expect(cellules(f)).toEqual([["Prénom", "Points"], ["=1+1", "12"], ["A & <B>"]]);
    expect(f.includes("<f>")).toBe(false);
  });
  it("lit les textes partagés, les cellules sautées et les entités", () => {
    const f = excel(`<x:worksheet ${NS}><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="7"><c r="B7"><f>SOMME(1)</f><v>4</v></c></row></sheetData></x:worksheet>`, [], "<sst><si><t>Zo&#233;</t></si><si><r><t>4e</t></r><r><t xml:space='preserve'> A</t></r><rPh><t>non</t></rPh></si></sst>");
    const r = lireTableur(f);
    expect(r).toEqual({ ok: true, lignes: [{ numero: 1, cellules: ["Zoé", "", "4e A"] }, { numero: 7, cellules: ["", "4"] }] });
  });
});

describe("fichiers hostiles", () => {
  const vide = "<worksheet><sheetData/></worksheet>";
  it("refuse par le contenu, pas par le nom", () => {
    expect(cellules(b("%PDF-1.7 abc"))).toBe("format");
    expect(cellules(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0]))).toBe("format");
    expect(cellules(archiver([{ nom: "word/document.xml", octets: b("<w/>") }]))).toBe("format");
    expect(cellules(b(""))).toBe("vide");
    expect(cellules(excel(vide))).toBe("vide");
    expect(cellules(Buffer.concat([b("PK\x03\x04"), Buffer.alloc(100, 1)]))).toBe("illisible");
  });
  it("refuse les macros, les entités XML et les archives coupées", () => {
    expect(cellules(excel(vide, [{ nom: "xl/vbaProject.bin", octets: b("x") }]))).toBe("macros");
    expect(cellules(excel(`<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><worksheet>&x;</worksheet>`))).toBe("format");
    const f = excel(vide);
    expect(cellules(f.subarray(0, f.length - 40))).toBe("illisible");
  });
  it("refuse une bombe : trop lourd, trop d'entrées, trop de lignes, trop gros une fois ouvert", () => {
    expect(cellules(Buffer.alloc(FICHIER_MAX + 1, 65))).toBe("trop_gros");
    expect(cellules(excel(vide, Array.from({ length: 200 }, (_, i) => ({ nom: `x${i}`, octets: b("") }))))).toBe("trop_gros");
    expect(cellules(b("a;b\n".repeat(LIGNES_MAX + 5)))).toBe("trop_de_lignes");
    expect(cellules(excel(`<worksheet>${" ".repeat(31_000_000)}</worksheet>`))).toBe("trop_gros");
  });
  it("une cellule très loin ne remplit pas la mémoire", () => {
    expect(cellules(excel(`<worksheet><sheetData><row r="1"><c r="A1"><v>1</v></c><c r="XFD1"><v>2</v></c></row></sheetData></worksheet>`))).toEqual([["1"]]);
  });
});
