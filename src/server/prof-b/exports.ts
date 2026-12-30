import "server-only";
import { and, eq } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { Format, OptionsFiche } from "@/ecrans/prof-b/contrats";
import type { TableauVue } from "@/ecrans/prof-b/PrfExport/PrfExport";
import type { ExportOkVue } from "@/ecrans/prof-b/PrfExportOk/PrfExportOk";
import { jourMois } from "@/i18n/dates-prof";
import { sansAccents } from "@/jeux/contenu/modeles";
import { messages } from "@/messages";
import { route } from "@/routes";
import { t, uuidV7, type Tx } from "@/server/db";
import { estFichier, FABRIQUES, TYPES_FICHIER, type Fabriques, type FormatFichier } from "@/server/exports/fabrique";
import { maintenant } from "@/server/horloge";
import type { MaClasse, Qui } from "@/server/prof-a/commun";
import { resultats } from "@/server/prof-a/defis";
import { fiche as ficheEleve } from "@/server/prof-a/suivi";
import { lireFicheJeu } from "./fiches";
import { lireOffre, prendreExport, quotaExports } from "./offre";

const JOURS = 7;
const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b.PrfExport" });

/** « les-mots-de-la-foret.docx » */
export const nomFichier = (titre: string, format: FormatFichier): string =>
  `${
    sansAccents(titre)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60)
      .replace(/-$/, "") || "fiche"
  }.${format}`;

export type ResultatExport = { etat: "pret"; id: string } | { etat: "pas_offert" } | { etat: "echec" } | { etat: "limite"; max: number; repart: string };

/**
 * Fabrique une fois pour compter les pages et prouver que le fichier existe, puis l'enregistre.
 * Le quota ne se prend qu'après une fabrication réussie, et la limite est appliquée par la base.
 */
export async function exporter(tx: Tx, qui: Qui, d: { jeu: string; format: Format; options: OptionsFiche }, fabriques: Fabriques = FABRIQUES): Promise<ResultatExport> {
  const fabrique = estFichier(d.format) ? fabriques[d.format] : undefined;
  if (!fabrique || !estFichier(d.format)) return { etat: "pas_offert" };
  const fiche = await lireFicheJeu(tx, d.jeu);
  if (!fiche) return { etat: "echec" };
  const offre = await lireOffre(tx, qui, maintenant());
  const quota = quotaExports(offre);
  const limite = { etat: "limite", max: quota.max ?? 0, repart: quota.repart } as const;
  if (quota.max !== null && quota.reste <= 0) return limite;
  let pages: number;
  try {
    ({ pages } = await fabrique(fiche, d.options));
  } catch (e) {
    // Ni le titre, ni le contenu : seulement le format et la sorte d'erreur.
    console.error(`Export ${d.format} : fabrication impossible`, e instanceof Error ? e.name : "");
    return { etat: "echec" };
  }
  if (!(await prendreExport(tx, offre))) return limite;
  const id = uuidV7();
  await tx.insert(t.exports_).values({ id, userId: qui.userId, gameId: d.jeu, kind: fiche.modele === "cartes" ? "cartes_memoire" : "fiche", format: d.format, options: { ...d.options }, fileName: nomFichier(fiche.titre, d.format), pages, status: "pret", expiresAt: new Date(maintenant().getTime() + JOURS * 86_400_000) });
  return { etat: "pret", id };
}

export const monExport = async (tx: Tx, id: string, qui: Pick<Qui, "userId">): Promise<boolean> => (await tx.select({ id: t.exports_.id }).from(t.exports_).where(and(eq(t.exports_.id, id), eq(t.exports_.userId, qui.userId)))).length > 0;

const options = (o: Record<string, boolean>): OptionsFiche => ({ corrige: o.corrige === true, gros: o.gros === true, niveaux: o.niveaux === true });
const lireExport = async (tx: Tx, id: string) => (await tx.select().from(t.exports_).where(eq(t.exports_.id, id)))[0];
type LigneExport = NonNullable<Awaited<ReturnType<typeof lireExport>>>;
/** Le fichier se refabrique à chaque téléchargement : aucun fichier n'est gardé nulle part. */
const disponible = (e: LigneExport, fabriques: Fabriques): e is LigneExport & { format: FormatFichier; gameId: string } => e.status === "pret" && estFichier(e.format) && Boolean(fabriques[e.format]) && e.gameId !== null && (!e.expiresAt || e.expiresAt > maintenant());

export async function exportPret(tx: Tx, id: string, fabriques: Fabriques = FABRIQUES): Promise<ExportOkVue | null> {
  const e = await lireExport(tx, id);
  if (!e || e.format === "csv" || e.format === "xlsx") return null;
  const o = options(e.options);
  return {
    format: e.format,
    nom: e.fileName,
    pages: e.pages ?? 1,
    cas: o.corrige && o.niveaux ? "tout" : o.niveaux ? "niveaux" : o.corrige ? "corrige" : "fiche",
    jeu: e.gameId,
    adresse: disponible(e, fabriques) ? `/enseignant/exporter/${id}/fichier` : null,
    jusquAu: e.expiresAt ? jourMois(e.expiresAt) : undefined,
  };
}

export async function telecharger(tx: Tx, id: string, fabriques: Fabriques = FABRIQUES): Promise<Response> {
  const absent = new Response(null, { status: 404 });
  const e = await lireExport(tx, id);
  if (!e || !disponible(e, fabriques)) return absent;
  const fiche = await lireFicheJeu(tx, e.gameId);
  if (!fiche) return absent;
  const { contenu } = await fabriques[e.format]!(fiche, options(e.options));
  return new Response(contenu, { headers: { "content-type": TYPES_FICHIER[e.format], "content-disposition": `attachment; filename="${e.fileName.replace(/[^\w.-]/g, "-")}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
}

// ---------------------------------------------------------------- Résultats d'un défi, bilan d'un élève

const pourcent = (n: number | null) => (n === null ? "—" : `${n} %`);

export async function tableauResultats(tx: Tx, qui: Qui, defi: string): Promise<TableauVue | null> {
  const r = await resultats(tx, qui, defi, maintenant());
  if (!r) return null;
  return {
    entete: texte("titreResultats", { titre: r.titre }),
    titre: texte("resultatsTitre", { titre: r.titre }),
    sous: texte("resultatsSous", { classe: r.classe.nom, faits: r.faits, total: r.total, moyenne: pourcent(r.moyenne) }),
    colonnes: [texte("resultatsColonne"), texte("resultatsTaux")],
    lignes: r.questions.map((q) => [q.texte, pourcent(q.juste)] as const),
    notes: [],
    retour: { href: route("PrfResultats", { id: defi }), texte: texte("retourResultats") },
  };
}

export async function tableauBilan(tx: Tx, qui: Qui, eleve: string, classes: readonly MaClasse[]): Promise<TableauVue | null> {
  const f = await ficheEleve(tx, qui, eleve, classes, maintenant());
  if (!f) return null;
  return {
    entete: texte("titreBilan", { titre: f.nom }),
    titre: texte("bilanTitre", { nom: f.nom }),
    sous: texte("bilanSous", { classe: f.classe.nom, semaine: f.semaine }),
    colonnes: [texte("bilanNotion"), texte("resultatsTaux")],
    lignes: f.notions.map((n) => [n.notion.nom, pourcent(n.score)] as const),
    // La note privée de l'enseignant n'y va jamais : cette feuille part à la maison.
    notes: f.partage ? [texte("bilanTemps", { minutes: f.minutes }), texte("bilanDefis", { faits: f.defis.faits, total: f.defis.total })] : [texte("bilanPartage")],
    retour: { href: route("PrfFiche", { id: eleve }), texte: texte("retourFiche") },
  };
}
