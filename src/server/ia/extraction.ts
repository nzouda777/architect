import "server-only";
import { COURS_MAX, FICHIER_COURS_MAX } from "@/ecrans/ia/contrats";
import { attribut, decoder, ouvrirArchive, parcourir, Refus } from "@/server/fichiers/archive";
import { nettoyer } from "./phrases";

// Un fichier déposé devient du texte, puis le fichier est oublié : il n'est écrit nulle part.
// Le type vient du contenu, jamais du nom. Rien n'est exécuté ni téléchargé.

export type RefusCours = "format" | "trop_gros" | "macros" | "illisible" | "vide" | "photo" | "ancien" | "trop_long" | "protege";
export type CoursLu = { ok: true; genre: "pdf" | "docx" | "pptx"; texte: string; coupe: boolean } | { ok: false; raison: RefusCours };

const DECOMPRESSE_MAX = 40_000_000;
/** Un Word avec des images, une présentation avec ses diapositives et leurs mises en page. */
const ENTREES_MAX = 1500;
const PAGES_MAX = 60;
const DIAPOS_MAX = 120;
const DELAI_PDF = 15_000;

const commence = (o: Buffer, ...octets: number[]) => octets.every((x, i) => o[i] === x);
export function genreDe(o: Buffer): "pdf" | "zip" | "jpg" | "png" | "ancien" | null {
  if (o.subarray(0, 1024).includes("%PDF-")) return "pdf";
  if (commence(o, 0x50, 0x4b, 0x03, 0x04)) return "zip";
  if (commence(o, 0xff, 0xd8, 0xff)) return "jpg";
  if (commence(o, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (commence(o, 0xd0, 0xcf, 0x11, 0xe0)) return "ancien";
  return null;
}

export async function lireCours(octets: Buffer): Promise<CoursLu> {
  if (octets.length > FICHIER_COURS_MAX) return { ok: false, raison: "trop_gros" };
  const genre = genreDe(octets);
  if (genre === null) return { ok: false, raison: "format" };
  if (genre === "ancien") return { ok: false, raison: "ancien" };
  if (genre === "jpg" || genre === "png") return { ok: false, raison: "photo" };
  try {
    const lu = genre === "pdf" ? { genre, texte: await lirePdf(octets) } : lireOffice(octets);
    const texte = nettoyer(lu.texte);
    if (!/\p{L}{2}/u.test(texte)) return { ok: false, raison: "vide" };
    return { ok: true, genre: lu.genre, texte: texte.slice(0, COURS_MAX), coupe: texte.length > COURS_MAX };
  } catch (e) {
    if (e instanceof Refus) return { ok: false, raison: e.raison === "trop_de_lignes" ? "trop_gros" : e.raison };
    if (e instanceof ErreurPdf) return { ok: false, raison: e.raison };
    // Le message de la bibliothèque peut citer le fichier : il n'est ni gardé ni montré.
    return { ok: false, raison: e instanceof Error && /password/i.test(e.name) ? "protege" : "illisible" };
  }
}

class ErreurPdf extends Error {
  constructor(readonly raison: RefusCours) {
    super(raison);
  }
}
async function lirePdf(octets: Buffer): Promise<string> {
  const { getDocumentProxy } = await import("unpdf");
  let minuterie: NodeJS.Timeout | undefined;
  const lire = async () => {
    // Copie : la bibliothèque prend possession du tampon. Ni script, ni police du système, ni adresse chargée.
    const pdf = await getDocumentProxy(new Uint8Array(octets), { useSystemFonts: false, stopAtErrors: false, enableXfa: false, verbosity: 0 });
    try {
      if (pdf.numPages > PAGES_MAX) throw new ErreurPdf("trop_long");
      const pages: string[] = [];
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const { items } = await page.getTextContent();
        let texte = "";
        for (const i of items) if ("str" in i) texte += i.str + (i.hasEOL ? "\n" : "");
        pages.push(texte);
        page.cleanup();
        if (pages.reduce((s, p) => s + p.length, 0) > COURS_MAX * 2) break;
      }
      return pages.join("\n\n");
    } finally {
      await pdf.loadingTask.destroy();
    }
  };
  try {
    return await Promise.race([lire(), new Promise<never>((_, non) => (minuterie = setTimeout(() => non(new ErreurPdf("illisible")), DELAI_PDF)))]);
  } finally {
    clearTimeout(minuterie);
  }
}

function lireOffice(octets: Buffer): { genre: "docx" | "pptx"; texte: string } {
  const lire = ouvrirArchive(octets, DECOMPRESSE_MAX, ENTREES_MAX);
  if (/macroEnabled/i.test(lire("[Content_Types].xml") ?? "")) throw new Refus("macros");
  const word = lire("word/document.xml");
  if (word !== null) return { genre: "docx", texte: paragraphes(word) };
  const diapos = lire.noms.flatMap((n) => {
    const m = /^ppt\/slides\/slide(\d{1,4})\.xml$/.exec(n);
    return m ? [{ n, rang: Number(m[1]) }] : [];
  });
  if (!diapos.length) throw new Refus("format");
  const ordre = ordreDiapos(lire) ?? diapos.sort((a, b) => a.rang - b.rang).map((d) => d.n);
  return { genre: "pptx", texte: ordre.slice(0, DIAPOS_MAX).map((n) => paragraphes(lire(n) ?? "")).join("\n\n") };
}
/** L'ordre des diapositives est celui de la présentation, pas celui des noms de fichiers. */
function ordreDiapos(lire: (nom: string) => string | null): string[] | null {
  const liens = new Map<string, string>();
  for (const m of parcourir(lire("ppt/_rels/presentation.xml.rels") ?? ""))
    if (m.genre !== "texte" && m.nom === "Relationship") liens.set(attribut(m.attributs, "Id") ?? "", (attribut(m.attributs, "Target") ?? "").replace(/^\/?(?:ppt\/)?/, "ppt/"));
  const r: string[] = [];
  for (const m of parcourir(lire("ppt/presentation.xml") ?? ""))
    if (m.genre !== "texte" && m.genre !== "ferme" && m.nom === "sldId") {
      const cible = liens.get(/r:id\s*=\s*"([^"]+)"/.exec(m.attributs)?.[1] ?? "");
      if (cible && /^ppt\/slides\/slide\d+\.xml$/.test(cible)) r.push(cible);
    }
  return r.length ? r : null;
}
/** Word et PowerPoint écrivent leur texte pareil : `p` pour un paragraphe, `t` pour un morceau. Le texte supprimé ou masqué n'est pas lu. */
function paragraphes(xml: string): string {
  let [texte, dansT, efface, cache] = ["", false, 0, false];
  for (const m of parcourir(xml)) {
    if (m.genre === "texte") {
      if (dansT && !efface && !cache) texte += decoder(m.texte);
      continue;
    }
    if (m.nom === "t") dansT = m.genre === "ouvre";
    else if (m.nom === "del" || m.nom === "moveFrom" || m.nom === "instrText") efface += m.genre === "ouvre" ? 1 : m.genre === "ferme" ? -1 : 0;
    else if (m.nom === "r" && m.genre === "ouvre") cache = false;
    else if (m.nom === "vanish") cache = attribut(m.attributs, "val") !== "0" && attribut(m.attributs, "val") !== "false";
    else if (m.nom === "p" && m.genre === "ferme") texte += "\n";
    else if ((m.nom === "br" || m.nom === "cr") && m.genre !== "ferme") texte += "\n";
    else if (m.nom === "tab" && m.genre === "seul") texte += " ";
  }
  return texte;
}
