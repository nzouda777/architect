import "server-only";
import { composer, type Bloc, type Feuille } from "@/ecrans/prof-b/composition";
import { xmlSur } from "@/server/fichiers/tableur";
import type { Fabrique } from "./contrat";
import { empaqueter, liens, NS, REL, TYPE } from "./ooxml";
import { mettreEnPages } from "./pdf";
import { corpsDe, cote, dire, estPlanche, HAUT_CARTE, largeurs, MARGE, surUneLigne, tailleQuiTient, UTILE } from "./textes";

// Les fiches en Word : titres, listes numérotées et tableaux de Word. L'enseignant change un mot, ajoute une ligne, et la numérotation suit.

/** Word compte en vingtièmes de point. */
const v = (points: number) => Math.round(points * 20);
const RETRAIT = 24;
const NOIR = "000000";

interface Style {
  gras?: boolean;
  taille?: number;
  police?: string;
}
const run = (texte: string, s: Style = {}) => `<w:r>${proprietes(s)}<w:t xml:space="preserve">${xmlSur(texte)}</w:t></w:r>`;
const proprietes = ({ gras, taille, police }: Style) => {
  const p = `${police ? `<w:rFonts w:ascii="${police}" w:hAnsi="${police}" w:eastAsia="${police}" w:cs="${police}"/>` : ""}${gras ? "<w:b/>" : ""}${taille ? `<w:sz w:val="${Math.round(taille * 2)}"/><w:szCs w:val="${Math.round(taille * 2)}"/>` : ""}`;
  return p && `<w:rPr>${p}</w:rPr>`;
};
const TAB = "<w:r><w:tab/></w:r>";
const COCHE = run("☐", { police: "Segoe UI Symbol" });

interface Para {
  style?: string;
  saut?: boolean;
  /** Reste avec le paragraphe suivant. */
  suit?: boolean;
  liste?: number;
  retrait?: number;
  centre?: boolean;
  onglets?: readonly { place: number; droite?: boolean }[];
  avant?: number;
  apres?: number;
  /** Un cadre, ou un trait pour écrire dessus : une vraie bordure, que Google Docs garde aussi. */
  bordure?: "cadre" | "trait";
  serre?: boolean;
}
/** L'ordre des propriétés est fixé par le format. */
const para = (contenu: string, p: Para = {}) =>
  `<w:p><w:pPr>${p.style ? `<w:pStyle w:val="${p.style}"/>` : ""}${p.suit ? "<w:keepNext/>" : ""}<w:keepLines/>${p.saut ? "<w:pageBreakBefore/>" : ""}${p.liste ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${p.liste}"/></w:numPr>` : ""}${p.bordure ? `<w:pBdr>${(p.bordure === "trait" ? ["bottom"] : ["top", "left", "bottom", "right"]).map((c) => `<w:${c} w:val="single" w:sz="6" w:space="${p.bordure === "trait" ? 1 : 6}" w:color="${NOIR}"/>`).join("")}</w:pBdr>` : ""}${p.onglets ? `<w:tabs>${p.onglets.map((o) => `<w:tab w:val="${o.droite ? "right" : "left"}" w:pos="${v(o.place)}"/>`).join("")}</w:tabs>` : ""}${p.avant !== undefined || p.apres !== undefined || p.serre ? `<w:spacing w:before="${v(p.avant ?? 0)}" w:after="${v(p.apres ?? 0)}"${p.serre ? ' w:line="20" w:lineRule="exact"' : ""}/>` : ""}${p.retrait ? `<w:ind w:left="${v(p.retrait)}"/>` : ""}${p.centre ? '<w:jc w:val="center"/>' : ""}</w:pPr>${contenu}</w:p>`;
/** Deux tableaux qui se suivent se colleraient. */
const espace = para("", { serre: true, apres: 8 });

interface Cellule {
  contenu: string;
  largeur: number;
  bord?: "plein" | "epais" | "pointille" | "aucun";
  gris?: boolean;
}
const BORDS = { plein: ["single", 6], epais: ["single", 14], pointille: ["dashed", 6], aucun: ["nil", 0] } as const;
const cellule = (c: Cellule) => {
  const [genre, epais] = BORDS[c.bord ?? "plein"];
  return `<w:tc><w:tcPr><w:tcW w:w="${v(c.largeur)}" w:type="dxa"/><w:tcBorders>${["top", "left", "bottom", "right"].map((x) => `<w:${x} w:val="${genre}"${epais ? ` w:sz="${epais}" w:space="0" w:color="${NOIR}"` : ""}/>`).join("")}</w:tcBorders>${c.gris ? '<w:shd w:val="clear" w:color="auto" w:fill="D0D0D0"/>' : ""}<w:vAlign w:val="center"/></w:tcPr>${c.contenu}</w:tc>`;
};
interface Rangee {
  cases: readonly Cellule[];
  haut?: number;
  exact?: boolean;
  entete?: boolean;
}
const tableau = (rangees: readonly Rangee[], marge = 5) => {
  const l = rangees[0]?.cases.map((c) => c.largeur) ?? [];
  const total = l.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblW w:w="${v(total)}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${v(marge)}" w:type="dxa"/><w:right w:w="${v(marge)}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${l.map((x) => `<w:gridCol w:w="${v(x)}"/>`).join("")}</w:tblGrid>${rangees.map((r) => `<w:tr><w:trPr><w:cantSplit/>${r.haut ? `<w:trHeight w:val="${v(r.haut)}" w:hRule="${r.exact ? "exact" : "atLeast"}"/>` : ""}${r.entete ? "<w:tblHeader/>" : ""}</w:trPr>${r.cases.map(cellule).join("")}</w:tr>`).join("")}</w:tbl>${espace}`;
};
const parRangees = <T>(l: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));
const auCentre = (texte: string, taille: number, gras = true) => para(run(texte, { gras, taille }), { centre: true, avant: 0, apres: 0 });

function corpsDuDocument(feuilles: readonly Feuille[], gros: boolean): { xml: string; listes: number } {
  const T = corpsDe(gros);
  let listes = 0;
  const bloc = (b: Bloc): string => {
    switch (b.genre) {
      case "texte":
        return para(run(b.texte, { gras: true }), { suit: true, avant: 8, apres: 4 });
      case "encadre":
        return para(`${run(`${b.titre} : `, { gras: true })}${run(b.texte)}`, { bordure: "cadre", avant: 14, apres: 14 });
      case "questions":
      case "reponses": {
        const liste = ++listes;
        return b.lignes
          .map((q) => {
            const reponse = "reponse" in q ? q : null;
            const question = reponse ? null : (q as Exclude<typeof q, { reponse: string }>);
            const suite = question?.aide ?? reponse?.detail;
            const choix = question?.choix ?? [];
            const reste = [
              ...(suite ? [{ xml: run(suite), p: { retrait: RETRAIT } }] : []),
              ...(choix.length && surUneLigne(choix, T, UTILE - RETRAIT)
                ? [{ xml: choix.map((c) => `${COCHE}${run(`\u00a0${c}`)}`).join(run("      ")), p: { retrait: RETRAIT } }]
                : choix.map((c) => ({ xml: `${COCHE}${run(`\u00a0${c}`)}`, p: { retrait: RETRAIT } }))),
              ...(question?.trait ? [{ xml: "", p: { retrait: RETRAIT, avant: T * 0.8, bordure: "trait" as const } }] : []),
            ] satisfies { xml: string; p: Para }[];
            const tete = `${q.texte ? run(reponse ? `${q.texte} ` : q.texte) : ""}${reponse ? run(reponse.reponse, { gras: true }) : ""}`;
            return [{ xml: tete, p: { liste } as Para }, ...reste].map(({ xml, p }, i, tous) => para(xml, { avant: 0, ...p, suit: i < tous.length - 1, apres: i === tous.length - 1 ? 8 : 2 })).join("");
          })
          .join("");
      }
      case "tableau": {
        const l = largeurs(b.parts, UTILE);
        const rangee = (cases: readonly string[], entete = false): Rangee => ({ entete, haut: T * 1.35 + 10, cases: cases.map((c, j) => ({ largeur: l[j]!, bord: entete ? "epais" : "plein", contenu: para(run(c, { gras: entete }), { avant: 2, apres: 2 }) })) });
        return tableau([rangee(b.entetes, true), ...b.lignes.map((x) => rangee(x))]);
      }
      case "relier": {
        const [l, milieu] = [UTILE * 0.38, UTILE * 0.24];
        const vide = (largeur: number): Cellule => ({ largeur, bord: "aucun", contenu: para("", { serre: true }) });
        return tableau(
          b.lignes.flatMap(([a, z], i): Rangee[] => [
            ...(i ? [{ haut: 10, exact: true, cases: [vide(l), vide(milieu), vide(l)] }] : []),
            { haut: T * 1.35 + 12, cases: [{ largeur: l, contenu: para(run(a), { avant: 3, apres: 3 }) }, vide(milieu), { largeur: l, contenu: para(run(z), { avant: 3, apres: 3 }) }] },
          ]),
        );
      }
      case "grille": {
        const c = b.lettres ? cote(b.colonnes, gros) : UTILE / b.colonnes;
        const cases = b.cases.map((texte, i): Cellule => {
          const forte = b.fortes?.has(i) ?? false;
          return { largeur: c, gris: forte, bord: forte ? "epais" : "plein", contenu: b.lettres ? auCentre(texte, Math.round(c * 0.5), forte) : auCentre(texte, tailleQuiTient([texte], "gras", c - 12, 66, gros ? 26 : 18, 8)) };
        });
        return espace + tableau(parRangees(cases, b.colonnes).map((r) => ({ cases: r, haut: b.lettres ? c : 74, exact: true })), b.lettres ? 0 : 5);
      }
      case "cartes":
        return tableau(parRangees(b.cases, 2).map((r) => ({ haut: HAUT_CARTE, exact: true, cases: r.map((c) => ({ largeur: UTILE / 2, bord: "pointille", contenu: auCentre(c, tailleQuiTient([c], "gras", UTILE / 2 - 14, HAUT_CARTE - 12, gros ? 32 : 22, 8)) })) })));
    }
  };
  const xml = feuilles
    .map((f, i) => {
      const saut = i > 0;
      if (estPlanche(f)) return para("", { saut, serre: true }) + f.blocs.map(bloc).join("");
      const entete = f.role === "eleve" ? para(`${run(dire("prenom"))}${TAB}${run(dire("date"))}`, { saut, onglets: [{ place: UTILE, droite: true }], apres: 8 }) : "";
      const titre = para(run(f.titre), { style: "Titre1", saut: saut && !entete, suit: true });
      return `${entete}${titre}${f.niveau ? para(run(f.niveau), { suit: true }) : ""}${f.consigne ? para(run(f.consigne, { gras: true }), { suit: true, avant: 2, apres: 10 }) : ""}${f.blocs.map(bloc).join("")}`;
    })
    .join("");
  return { xml, listes };
}

const W = `xmlns:w="${NS}/wordprocessingml/2006/main" xmlns:r="${REL}"`;
const champ = (nom: string) => `<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> ${nom} </w:instrText></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;

export const docx: Fabrique = async (fiche, options) => {
  const feuilles = composer(fiche, options, dire);
  const { xml, listes } = corpsDuDocument(feuilles, options.gros);
  const T = corpsDe(options.gros);
  const police = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/>';
  const styles = `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${police}<w:sz w:val="${T * 2}"/><w:szCs w:val="${T * 2}"/><w:lang w:val="fr-CA" w:eastAsia="fr-CA" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="${v(T * 1.35)}" w:lineRule="atLeast"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr>${police}<w:sz w:val="${T * 2}"/><w:szCs w:val="${T * 2}"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="80" w:after="40"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="${options.gros ? 52 : 40}"/><w:szCs w:val="${options.gros ? 52 : 40}"/></w:rPr></w:style></w:styles>`;
  // Une liste par bloc, avec sa propre définition : chacune recommence à 1 dans tous les logiciels.
  const l = Array.from({ length: listes }, (_, i) => i + 1);
  const numeros = `<w:numbering ${W}>${l.map((n) => `<w:abstractNum w:abstractNumId="${n}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${v(RETRAIT)}" w:hanging="${v(RETRAIT)}"/></w:pPr></w:lvl></w:abstractNum>`).join("")}${l.map((n) => `<w:num w:numId="${n}"><w:abstractNumId w:val="${n}"/></w:num>`).join("")}</w:numbering>`;
  const document = `<w:document ${W}><w:body>${xml}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="${v(MARGE)}" w:right="${v(MARGE)}" w:bottom="${v(MARGE)}" w:left="${v(MARGE)}" w:header="360" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const pied = `<w:ftr ${W}><w:p><w:pPr><w:jc w:val="right"/></w:pPr>${champ("PAGE")}<w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t xml:space="preserve"> / </w:t></w:r>${champ("NUMPAGES")}</w:p></w:ftr>`;
  const reglages = `<w:settings ${W}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="fr-CA"/></w:settings>`;
  const T_ = `${TYPE}.wordprocessingml`;
  const contenu = empaqueter("word/document.xml", fiche.titre, [
    { nom: "word/document.xml", type: `${T_}.document.main+xml`, xml: document },
    liens("word/_rels/document.xml.rels", [["rId1", "styles", "styles.xml"], ["rId2", "numbering", "numbering.xml"], ["rId3", "footer", "footer1.xml"], ["rId4", "settings", "settings.xml"]]),
    { nom: "word/styles.xml", type: `${T_}.styles+xml`, xml: styles },
    { nom: "word/numbering.xml", type: `${T_}.numbering+xml`, xml: numeros },
    { nom: "word/footer1.xml", type: `${T_}.footer+xml`, xml: pied },
    { nom: "word/settings.xml", type: `${T_}.settings+xml`, xml: reglages },
  ]);
  return { contenu, pages: mettreEnPages(feuilles, options.gros).length };
};
