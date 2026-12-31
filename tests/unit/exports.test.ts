import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";
import { aDeuxNiveaux, composer, type Dire } from "@/ecrans/prof-b/composition";
import type { FicheVue, OptionsFiche } from "@/ecrans/prof-b/contrats";
import { SigneAbsent } from "@/server/exports/contrat";
import { FABRIQUES, type FormatFichier } from "@/server/exports/fabrique";
import { decoder, ouvrirArchive, parcourir } from "@/server/fichiers/archive";
import { FICHES, TYPES_JEUX } from "../aide/fiches";

vi.mock("server-only", () => ({}));

const FORMATS = ["docx", "pptx", "pdf"] as const;
const ELEVE: OptionsFiche = { corrige: false, gros: false, niveaux: false };
const TOUT: OptionsFiche = { corrige: true, gros: false, niveaux: true };
const faire = async (format: FormatFichier, f: FicheVue, o: OptionsFiche) => FABRIQUES[format]!(f, o);

/** Ouvre un fichier Office : chaque partie se lit, chaque balise se ferme, chaque lien mène quelque part. */
function ouvrir(octets: Uint8Array) {
  const lire = ouvrirArchive(Buffer.from(octets), 60_000_000, 2000);
  const parties = lire.noms.map((nom) => ({ nom, xml: lire(nom)! }));
  for (const { nom, xml } of parties) {
    const pile: string[] = [];
    for (const m of parcourir(xml)) {
      if (m.genre === "ouvre") pile.push(m.nom);
      if (m.genre === "ferme") expect(pile.pop(), nom).toBe(m.nom);
    }
    expect(pile, nom).toEqual([]);
    expect(xml.replace(/&(?:amp|lt|gt|quot|apos|#\d+);/g, ""), nom).not.toContain("&");
    if (nom.endsWith(".rels")) {
      const dossier = nom.replace(/_rels\/[^/]*$/, "");
      for (const [, cible] of xml.matchAll(/Target="([^"]*)"/g)) expect(lire.noms, nom).toContain(new URL(cible!, `http://x/${dossier}`).pathname.slice(1));
    } else if (nom !== "[Content_Types].xml") expect(lire("[Content_Types].xml"), nom).toContain(`PartName="/${nom}"`);
  }
  return { lire, noms: lire.noms, parties };
}
/** Tout ce que le fichier contient de lisible, propriétés et attributs compris, page par page (ou diapositive par diapositive). */
async function relire(format: FormatFichier, octets: Uint8Array): Promise<{ pages: string[]; tout: string }> {
  if (format === "pdf") {
    const d = await getDocumentProxy(new Uint8Array(octets));
    const pages: string[] = [];
    for (let i = 1; i <= d.numPages; i++) {
      const p = await d.getPage(i);
      expect(p.view).toEqual([0, 0, 612, 792]);
      const { items } = await p.getTextContent();
      for (const x of items)
        if ("transform" in x && x.str.trim()) {
          const [, , , , gauche, bas] = x.transform as number[];
          expect(gauche!, x.str).toBeGreaterThanOrEqual(36);
          expect(gauche! + x.width, x.str).toBeLessThanOrEqual(612 - 36);
          expect(bas!, x.str).toBeGreaterThanOrEqual(30);
        }
      pages.push(items.map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : "") : "")).join(""));
    }
    return { pages, tout: `${pages.join("\n")}\n${JSON.stringify((await d.getMetadata()).info)}` };
  }
  const { parties } = ouvrir(octets);
  const textes = (xml: string) => {
    let r = "";
    for (const m of parcourir(xml)) {
      if (m.genre === "texte") r += decoder(m.texte);
      else if (m.genre === "ferme" && (m.nom === "p" || m.nom === "title")) r += "\n";
      else if (m.nom === "pageBreakBefore") r += "\f";
    }
    return r;
  };
  const corps = parties.filter((p) => (format === "docx" ? p.nom === "word/document.xml" : /^ppt\/slides\/slide\d+\.xml$/.test(p.nom)));
  return { pages: format === "docx" ? textes(corps[0]!.xml).split("\f") : corps.map((p) => textes(p.xml)), tout: parties.map((p) => `${textes(p.xml)}\n${p.nom.startsWith("docProps") || /slide\d|document/.test(p.nom) ? decoder([...p.xml.matchAll(/ (?:name|descr|title)="([^"]*)"/g)].map((m) => m[1]).join("\n")) : ""}`).join("\n") };
}
const plat = (s: string) => s.replace(/[\s\u00a0]+/g, " ");
const colle = (s: string) => s.replace(/\s+/g, "");

describe.each(FORMATS)("%s", (format) => {
  it.each(TYPES_JEUX)("%s : le corrigé est complet, sur ses propres pages", async (type) => {
    const f: FicheVue = FICHES[type];
    const { contenu, pages: annoncees } = await faire(format, f, TOUT);
    const { pages, tout } = await relire(format, contenu);
    if (format !== "docx") expect(pages).toHaveLength(annoncees);
    expect(plat(tout)).toContain(plat(f.titre));
    const corrige = type === "cartes" && format !== "pptx" ? pages.slice(-1) : pages.filter((p) => /^\s*(?:Corrigé : |Réponse \d)/.test(p));
    expect(corrige.length).toBeGreaterThan(0);
    for (const l of f.lignes) {
      expect(colle(corrige.join("\n")), l.reponse).toContain(colle(l.reponse));
      if (l.explication) expect(colle(corrige.join("\n"))).toContain(colle(l.explication));
    }
    // La feuille de l'élève n'est jamais aussi une feuille de réponses.
    if (format !== "pptx" && type !== "cartes") for (const p of corrige) expect(p).not.toContain("Prénom");
  });

  it.each(["mots", "phrase", "lettres", "cartes", "trous", "frise", "carte", "calcul"] as const)("%s : sans corrigé, aucune réponse nulle part dans le fichier", async (type) => {
    const f: FicheVue = FICHES[type];
    // Au tableau, le calcul montre ses choix : ils sont dans l'autre essai.
    const sansChoix = { ...f, lignes: f.lignes.map((l) => ({ ...l, choix: undefined })) };
    const { contenu } = await faire(format, sansChoix, ELEVE);
    const { tout } = await relire(format, contenu);
    for (const l of f.lignes) {
      expect(plat(tout), l.reponse).not.toMatch(new RegExp(`(?<![\\p{L}\\d])${l.reponse}(?![\\p{L}\\d])`, "u"));
      if (l.explication) expect(plat(tout)).not.toContain(l.explication);
    }
    expect(tout).not.toMatch(/Corrigé|Les réponses|Réponse \d/);
  });

  it.each(["quiz", "tri", "bingo", "enquete", "calcul", "mots", "carte", "frise"] as const)("%s : changer les réponses ne change pas un octet de la version de l'élève", async (type) => {
    const f: FicheVue = FICHES[type];
    const possibles = type === "enquete" ? ["Milo"] : f.categories ?? [];
    const autre: FicheVue = { ...f, lignes: f.lignes.map((l, i) => ({ ...l, reponse: l.choix?.find((c) => c !== l.reponse) ?? possibles[(possibles.indexOf(l.reponse) + 1) % possibles.length] ?? `AUTRE${i}`, explication: "Tout autre chose." })) };
    const [a, b] = await Promise.all([faire(format, f, ELEVE), faire(format, autre, ELEVE)]);
    expect(Buffer.from(a.contenu).equals(Buffer.from(b.contenu))).toBe(true);
    const [c, d] = await Promise.all([faire(format, f, TOUT), faire(format, autre, TOUT)]);
    expect(Buffer.from(c.contenu).equals(Buffer.from(d.contenu))).toBe(false);
  });

  it("écrit un texte d'enseignant comme du texte, jamais comme du code", async () => {
    const pieges = ["</w:t></w:r><w:r><w:br/>", "<a:t>&amp; & \"x\" 'y' ]]>", "=CMD|'/C calc'!A0 {HYPERLINK \"x\"}", ") Tj ET (\\) \\101 % / <<", "Élève, œuvre, Noël, ça, où, « 5 ÷ 2 » − 1 ≤ 3 €…", "a\u0007b\u0000c"];
    const f: FicheVue = { modele: "quiz", titre: "L'été & <Noël> \"œuf\"", lignes: pieges.map((question, i) => ({ question, reponse: `R${i}`, choix: [`R${i}`, pieges[(i + 1) % pieges.length]!, "non"] })) };
    const { contenu } = await faire(format, f, TOUT).catch((e: unknown) => {
      // Un caractère de contrôle n'a pas de dessin : le PDF le dit, il ne l'invente pas.
      expect([format, e instanceof SigneAbsent]).toEqual(["pdf", true]);
      return faire(format, { ...f, lignes: f.lignes.slice(0, 5).map((l) => ({ ...l, choix: [l.reponse, "oui", "non"] })) }, TOUT);
    });
    const { tout } = await relire(format, contenu);
    for (const p of pieges.slice(0, 5)) expect(colle(tout), p).toContain(colle(p.normalize("NFC")));
    expect(colle(tout)).toContain(colle(f.titre));
    if (format === "docx") {
      const { lire } = ouvrir(contenu);
      expect(lire("word/document.xml")).not.toMatch(/<w:br\/>|instrText|fldChar|hyperlink|<w:vanish/);
      expect([...lire("word/footer1.xml")!.matchAll(/<w:instrText[^>]*>([^<]*)/g)].map((m) => m[1]!.trim())).toEqual(["PAGE", "NUMPAGES"]);
    }
  });

  it("des contenus longs restent dans la page et entiers", async () => {
    const long = (n: number, i: number) => `Question ${i} : ${"anticonstitutionnellement parlant, ".repeat(20)}`.slice(0, n);
    const lignes = Array.from({ length: 20 }, (_, i) => ({ question: `${long(300, i)} fin${i}.`, reponse: `${"x".repeat(110)}r${i}`, explication: `${long(400, i)} bout${i}.` }));
    for (const f of [
      { modele: "quiz", titre: "Un titre très long ".repeat(8).trim(), lignes: lignes.map((l) => ({ ...l, choix: [l.reponse, long(160, 1), long(159, 2)] })) },
      { modele: "tri", titre: "T", lignes, categories: ["A".repeat(40), "Solide et dur"] },
      { modele: "paires", titre: "P", lignes },
      { modele: "cartes", titre: "C", lignes },
      { modele: "bingo", titre: "B", lignes, cases: Array.from({ length: 16 }, () => "anticonstitutionnellement") },
    ] satisfies FicheVue[])
      for (const gros of [false, true]) {
        const { contenu, pages } = await faire(format, f, { ...TOUT, gros });
        const { tout, pages: lues } = await relire(format, contenu);
        for (const [i, l] of lignes.entries()) {
          expect(colle(tout), `${f.modele} ${i}`).toContain(`fin${i}.`);
          expect(colle(tout)).toContain(colle(l.reponse));
        }
        if (format === "pdf") expect(lues).toHaveLength(pages);
      }
  });

  it("n'écrit ni auteur, ni date, ni note, ni texte caché, ni image", async () => {
    const { contenu } = await faire(format, FICHES.quiz, TOUT);
    const brut = Buffer.from(contenu).toString("latin1");
    if (format === "pdf") return expect(brut).not.toMatch(/\/Author|\/CreationDate|\/Annot|\/XObject|\/JavaScript/);
    const { noms, parties } = ouvrir(contenu);
    expect(noms.filter((n) => /note|comment|media|custom|embed/i.test(n))).toEqual([]);
    expect(parties.map((p) => p.xml).join("")).not.toMatch(/dc:creator|lastModifiedBy|dcterms|show="0"|w:vanish|<w:del |<w:ins |w:drawing|<p:pic/);
  });
});

describe("contenu des feuilles", () => {
  const dire: Dire = (cle, v) => `${cle}${v ? `:${Object.values(v).join()}` : ""}`;
  it("une version simple existe seulement quand elle aide vraiment", () => {
    for (const type of TYPES_JEUX) expect(aDeuxNiveaux(FICHES[type]), type).toBe(type !== "cartes");
    expect(aDeuxNiveaux({ modele: "mots", titre: "x", lignes: [{ question: "ARBRE", reponse: "ARBRE" }] })).toBe(false);
    // Une seule réponse possible : la liste la donnerait.
    expect(aDeuxNiveaux({ modele: "trous", titre: "x", lignes: [{ question: "Un ___", reponse: "a" }, { question: "Le ___", reponse: "a" }] })).toBe(false);
    expect(composer(FICHES.cartes, TOUT, dire).map((f) => f.role)).toEqual(["eleve", "corrige"]);
  });
  it("ni la frise, ni les paires, ni une liste ne sont dans l'ordre des réponses, quel que soit le titre", () => {
    for (let i = 0; i < 200; i++) {
      const frise = composer({ ...FICHES.frise, titre: `t${i}` }, ELEVE, dire)[0]!.blocs[0]!;
      expect(frise.genre === "tableau" && frise.lignes.map((l) => l[1])).not.toEqual(FICHES.frise.lignes.map((l) => l.question));
      const paires = composer({ ...FICHES.paires, titre: `t${i}` }, ELEVE, dire)[0]!.blocs[0]!;
      expect(paires.genre === "relier" && paires.lignes.map((l) => l[1])).not.toEqual(FICHES.paires.lignes.map((l) => l.reponse));
      const aide = composer({ ...FICHES.trous, titre: `t${i}` }, { ...ELEVE, niveaux: true }, dire)[1]!.blocs.at(-1)!;
      expect(aide.genre === "encadre" && aide.texte).not.toBe(FICHES.trous.lignes.map((l) => l.reponse).join(", "));
    }
  });
  it("au dos de chaque carte, sa réponse : le verso est en miroir", () => {
    const [recto, verso] = composer(FICHES.cartes, TOUT, dire).map((f) => (f.blocs[0]!.genre === "cartes" ? f.blocs[0]!.cases : []));
    recto!.forEach((q, i) => expect(verso![i % 2 ? i - 1 : i + 1]).toBe(FICHES.cartes.lignes.find((l) => l.question === q)?.reponse ?? ""));
  });
  it("une enquête simple garde la solution parmi trois personnes", () => {
    const simple = composer(FICHES.enquete, { ...ELEVE, niveaux: true }, dire)[1]!.blocs[0]!;
    expect(simple.genre === "tableau" && simple.lignes.length).toBe(3);
    expect(JSON.stringify(simple)).toContain("Théo");
  });
  it("PowerPoint : chaque réponse a sa diapositive, juste après sa question", async () => {
    const { pages } = await relire("pptx", (await faire("pptx", FICHES.quiz, TOUT)).contenu);
    expect(pages.map((p) => p.trim().split("\n")[0])).toEqual(["Phare du savoir", "Question 1", "Réponse 1", "Question 2", "Réponse 2", "Question 3", "Réponse 3"]);
  });
  it("Word : listes et tableaux de Word, format lettre", async () => {
    const { lire } = ouvrir((await faire("docx", FICHES.tri, TOUT)).contenu);
    const xml = lire("word/document.xml")!;
    expect(xml).toContain('<w:pgSz w:w="12240" w:h="15840"/>');
    expect(xml.match(/<w:tbl>/g)).toHaveLength(2);
    expect(xml).toContain("<w:tblHeader/>");
    expect(xml).toMatch(/<w:numId w:val="1"\/>/);
    expect(xml.match(/<w:pageBreakBefore\/>/g)).toHaveLength(2);
  });
});
