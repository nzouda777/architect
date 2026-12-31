import "server-only";
import type { Bloc } from "@/ecrans/prof-b/composition";
import { couper, largeurDe } from "@/server/fichiers/pdf";
import { xmlSur } from "@/server/fichiers/tableur";
import type { Fabrique } from "./contrat";
import { composerDiapos, type DiapoNumerotee } from "./diapos";
import { empaqueter, liens, NS, REL, TYPE, type Partie } from "./ooxml";
import { largeurs, tailleQuiTient } from "./textes";

// Les diapositives pour la classe : vrais titres, vraies zones de texte et vrais tableaux de PowerPoint. Aucune note du présentateur :
// une réponse cachée dans les notes partirait avec le fichier.

const [L, H] = [960, 540];
const emu = (points: number) => Math.round(points * 12_700);
/** Sous le titre. */
const ZONE = { x: 48, y: 122, l: L - 96, h: H - 122 - 32 };
const NUIT = "141B3D";
const TRAIT = "141B3D";
const LETTRES = "ABCDEFGH";

const A = `xmlns:a="${NS}/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="${NS}/presentationml/2006/main"`;
interface Texte {
  texte: string;
  taille: number;
  gras?: boolean;
}
const run = (t: Texte) => (t.texte ? `<a:r><a:rPr lang="fr-CA" sz="${t.taille * 100}"${t.gras ? ' b="1"' : ""} dirty="0"/><a:t>${xmlSur(t.texte)}</a:t></a:r>` : `<a:endParaRPr lang="fr-CA" sz="${t.taille * 100}"/>`);
const ligne = (t: Texte, o: { centre?: boolean; avant?: number } = {}) => `<a:p><a:pPr${o.centre ? ' algn="ctr"' : ""}><a:spcBef><a:spcPts val="${(o.avant ?? 0) * 100}"/></a:spcBef><a:buNone/></a:pPr>${run(t)}</a:p>`;
const place = (x: number, y: number, l: number, h: number, nom = "a") => `<${nom}:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(l)}" cy="${emu(h)}"/></${nom}:xfrm>`;
const zone = (id: number, nom: string, lignes: string, ancre: "t" | "ctr" = "ctr") =>
  `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nom}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${place(ZONE.x, ZONE.y, ZONE.l, ZONE.h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${ancre}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${lignes}</p:txBody></p:sp>`;

interface Cellule {
  texte: string;
  taille: number;
  gras?: boolean;
  centre?: boolean;
  gris?: boolean;
  bord?: "plein" | "aucun";
}
const cellule = (c: Cellule, marge: number) => {
  const bord = (n: string) => (c.bord === "aucun" ? `<a:${n} w="0"><a:noFill/></a:${n}>` : `<a:${n} w="${c.gris ? 28_575 : 12_700}"><a:solidFill><a:srgbClr val="${TRAIT}"/></a:solidFill></a:${n}>`);
  return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${ligne(c, { centre: c.centre })}</a:txBody><a:tcPr marL="${emu(marge)}" marR="${emu(marge)}" marT="0" marB="0" anchor="ctr">${["lnL", "lnR", "lnT", "lnB"].map(bord).join("")}${c.gris ? '<a:solidFill><a:srgbClr val="D0D0D0"/></a:solidFill>' : "<a:noFill/>"}</a:tcPr></a:tc>`;
};
function tableau(rangees: readonly (readonly Cellule[])[], colonnes: readonly number[], hauts: readonly number[], marge = 8, entete = false): string {
  const [l, h] = [colonnes.reduce((a, b) => a + b, 0), hauts.reduce((a, b) => a + b, 0)];
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="3" name="Tableau"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${place((L - l) / 2, ZONE.y + Math.max(0, (ZONE.h - h) / 2), l, h, "p")}<a:graphic><a:graphicData uri="${NS}/drawingml/2006/table"><a:tbl><a:tblPr${entete ? ' firstRow="1"' : ""}/><a:tblGrid>${colonnes.map((c) => `<a:gridCol w="${emu(c)}"/>`).join("")}</a:tblGrid>${rangees.map((r, i) => `<a:tr h="${emu(hauts[i]!)}">${r.map((c) => cellule(c, marge)).join("")}</a:tr>`).join("")}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}
/** La plus grande taille où toutes les rangées tiennent ensemble. */
function rangeesQuiTiennent(rangees: readonly (readonly string[])[], colonnes: readonly number[], max: number, gras: (i: number) => boolean): { taille: number; hauts: number[] } {
  for (let taille = max; ; taille--) {
    const hauts = rangees.map((r, i) => Math.max(...r.map((c, j) => couper(c, gras(i) ? "gras" : "normal", taille, colonnes[j]! - 20).length)) * taille * 1.2 + 12);
    const total = hauts.reduce((a, b) => a + b, 0);
    // La place qui reste se partage : des rangées hautes se lisent mieux de loin.
    const plus = Math.max(0, Math.min(16, (ZONE.h - total) / hauts.length));
    if (taille <= 9 || total <= ZONE.h) return { taille, hauts: hauts.map((h) => h + plus) };
  }
}

function dessiner(b: Bloc, debut: number | null): string {
  const n = (i: number) => (debut === null ? "" : `${debut + i}. `);
  switch (b.genre) {
    case "texte":
      return zone(3, "Texte", ligne({ texte: b.texte, taille: tailleQuiTient([b.texte], "normal", ZONE.l, ZONE.h, 36, 12) }));
    case "encadre": {
      const taille = tailleQuiTient([b.titre, b.texte], "gras", ZONE.l, ZONE.h - 20, 36, 10);
      return zone(3, "Texte", ligne({ texte: b.titre, taille, gras: true }) + ligne({ texte: b.texte, taille }, { avant: 10 }));
    }
    case "questions": {
      const l = b.lignes.flatMap((q, i) => [{ texte: `${n(i)}${q.texte}`, gras: b.lignes.length === 1 }, ...(q.aide ? [{ texte: q.aide }] : []), ...(q.choix ?? []).map((c, k) => ({ texte: `${LETTRES[k] ?? "-"}. ${c}` }))]);
      const taille = tailleQuiTient(l.map((x) => x.texte), "gras", ZONE.l, ZONE.h - 14 * (l.length - 1), 40, 9);
      return zone(3, "Question", l.map((x, i) => ligne({ ...x, taille }, { avant: i ? 14 : 0 })).join(""));
    }
    case "reponses": {
      const seule = b.lignes.length === 1;
      const l: { texte: string; fin?: string; gras?: boolean; part: number }[] = b.lignes.flatMap((r, i) => (seule ? [...(r.texte ? [{ texte: r.texte, part: 0.65 }] : []), { texte: r.reponse, gras: true, part: 1 }, ...(r.detail ? [{ texte: r.detail, part: 0.6 }] : [])] : [{ texte: `${n(i)}${r.texte ? `${r.texte} ` : ""}`, fin: r.reponse, part: 1 }, ...(r.detail ? [{ texte: r.detail, part: 0.75 }] : [])]));
      const plein = (x: (typeof l)[number]) => `${x.texte}${x.fin ?? ""}`;
      let taille = seule ? 44 : 32;
      const haut = (t: number) => l.reduce((s, x) => s + couper(plein(x), "gras", Math.round(t * x.part), ZONE.l).length * Math.round(t * x.part) * 1.25 + 12, 0);
      while (taille > 10 && haut(taille) > ZONE.h) taille--;
      return zone(
        3,
        "Réponse",
        l
          .map((x, i) => {
            const t = Math.round(taille * x.part);
            const fin = x.fin ? run({ texte: x.fin, taille: t, gras: true }) : "";
            return ligne({ texte: x.texte, taille: t, gras: x.gras }, { avant: i ? 10 : 0 }).replace("</a:p>", () => `${fin}</a:p>`);
          })
          .join(""),
      );
    }
    case "tableau": {
      const colonnes = largeurs(b.parts, ZONE.l);
      const rangees = [b.entetes, ...b.lignes];
      const { taille, hauts } = rangeesQuiTiennent(rangees, colonnes, 28, (i) => i === 0);
      return tableau(rangees.map((r, i) => r.map((texte): Cellule => ({ texte, taille, gras: i === 0 }))), colonnes, hauts, 8, true);
    }
    case "relier": {
      const colonnes = [ZONE.l * 0.38, ZONE.l * 0.24, ZONE.l * 0.38];
      const { taille, hauts } = rangeesQuiTiennent(b.lignes.map(([a, z]) => [a, "", z]), colonnes, 28, () => false);
      return tableau(b.lignes.map(([a, z]): Cellule[] => [{ texte: a, taille }, { texte: "", taille, bord: "aucun" }, { texte: z, taille }]), colonnes, hauts);
    }
    case "grille": {
      const rangees = Math.ceil(b.cases.length / b.colonnes);
      const h = b.lettres ? Math.min(ZONE.h / rangees, ZONE.l / b.colonnes) : ZONE.h / rangees;
      const l = b.lettres ? h : ZONE.l / b.colonnes;
      const cases = b.cases.map((texte, i): Cellule => {
        const forte = b.fortes?.has(i) ?? false;
        return { texte, centre: true, gras: forte || !b.lettres, gris: forte, taille: b.lettres ? Math.floor(h * 0.55) : tailleQuiTient([texte], "gras", l - 20, h - 10, 32, 9) };
      });
      return tableau(Array.from({ length: rangees }, (_, i) => cases.slice(i * b.colonnes, (i + 1) * b.colonnes)), Array.from({ length: b.colonnes }, () => l), Array.from({ length: rangees }, () => h), b.lettres ? 0 : 8);
    }
    case "cartes":
      return "";
  }
}

const GROUPE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const titre = (corps: string) => `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>${corps}</p:sp>`;
const diapo = (d: DiapoNumerotee) => {
  let taille = 36;
  while (taille > 16 && largeurDe(d.titre, "gras", taille) > ZONE.l * (taille > 24 ? 1 : 1.8)) taille--;
  return `<p:sld ${A}><p:cSld><p:spTree>${GROUPE}${titre(`<p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>${run({ texte: d.titre, taille })}</a:p></p:txBody>`)}${dessiner(d.bloc, d.debut)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
};

const COULEURS = ["dk1:000000", "lt1:FFFFFF", `dk2:${NUIT}`, "lt2:F4F6FD", "accent1:2340C8", "accent2:C8401A", "accent3:1B6B3C", "accent4:FFC21A", "accent5:0F6E7C", "accent6:3A2466", "hlink:2340C8", "folHlink:16298A"].map((c) => c.split(":") as [string, string]);
const POLICE = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
const PLEIN = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const THEME = `<a:theme xmlns:a="${NS}/drawingml/2006/main" name="Architect"><a:themeElements><a:clrScheme name="Architect">${COULEURS.map(([n, c]) => `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`).join("")}</a:clrScheme><a:fontScheme name="Architect"><a:majorFont>${POLICE}</a:majorFont><a:minorFont>${POLICE}</a:minorFont></a:fontScheme><a:fmtScheme name="Architect"><a:fillStyleLst>${PLEIN.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="9525">${PLEIN}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${PLEIN.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const TITRE_MODELE = titre(`<p:spPr>${place(ZONE.x, 28, ZONE.l, 78)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="fr-CA"/><a:t>Titre</a:t></a:r></a:p></p:txBody>`);
const style = (taille: number, gras: boolean, couleur: string) => `<a:lvl1pPr algn="l"><a:buNone/><a:defRPr sz="${taille}"${gras ? ' b="1"' : ""}><a:solidFill><a:schemeClr val="${couleur}"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr>`;
const MODELE = `<p:sldMaster ${A}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUPE}${TITRE_MODELE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${style(3600, true, "tx2")}</p:titleStyle><p:bodyStyle>${style(2800, false, "tx1")}</p:bodyStyle><p:otherStyle>${style(1800, false, "tx1")}</p:otherStyle></p:txStyles></p:sldMaster>`;
const DISPOSITION = `<p:sldLayout ${A} type="titleOnly" preserve="1"><p:cSld name="Titre seul"><p:spTree>${GROUPE}${titre('<p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="fr-CA"/><a:t>Titre</a:t></a:r></a:p></p:txBody>')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

export const pptx: Fabrique = async (fiche, options) => {
  const diapos = composerDiapos(fiche, options.corrige);
  const P = `${TYPE}.presentationml`;
  const parties: Partie[] = [
    {
      nom: "ppt/presentation.xml",
      type: `${P}.presentation.main+xml`,
      xml: `<p:presentation ${A}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${diapos.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${emu(L)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    },
    liens("ppt/_rels/presentation.xml.rels", [["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ...diapos.map((_, i): [string, string, string] => [`rId${i + 3}`, "slide", `slides/slide${i + 1}.xml`])]),
    { nom: "ppt/theme/theme1.xml", type: `${TYPE}.theme+xml`, xml: THEME },
    { nom: "ppt/slideMasters/slideMaster1.xml", type: `${P}.slideMaster+xml`, xml: MODELE },
    liens("ppt/slideMasters/_rels/slideMaster1.xml.rels", [["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]]),
    { nom: "ppt/slideLayouts/slideLayout1.xml", type: `${P}.slideLayout+xml`, xml: DISPOSITION },
    liens("ppt/slideLayouts/_rels/slideLayout1.xml.rels", [["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]),
    ...diapos.flatMap((d, i): Partie[] => [{ nom: `ppt/slides/slide${i + 1}.xml`, type: `${P}.slide+xml`, xml: diapo(d) }, liens(`ppt/slides/_rels/slide${i + 1}.xml.rels`, [["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]])]),
  ];
  return { contenu: empaqueter("ppt/presentation.xml", fiche.titre, parties), pages: diapos.length };
};
