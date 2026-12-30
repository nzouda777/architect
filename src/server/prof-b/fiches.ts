import "server-only";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { FicheVue, Modele } from "@/ecrans/prof-b/contrats";
import { t, type Tx } from "@/server/db";
import { modeleActif } from "@/server/modeles";
import { reponseLue } from "@/server/reponses";

/** Jeu que je peux ouvrir : le mien, un jeu d'Architect, ou un jeu publié. La base décide ; ici on écarte ce qui n'est pas prêt, et les modèles retirés. */
export const jeuLisible = async (tx: Tx, id: string): Promise<boolean> => (await tx.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.id, id), eq(t.games.status, "pret"), isNull(t.games.deletedAt), modeleActif(tx)))).length > 0;

const enTexte = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : Array.isArray(v) ? v.map(enTexte).join(" ") : "");
const textes = (v: unknown): string[] | undefined => (Array.isArray(v) && v.length ? v.map(enTexte) : undefined);

/** Le contenu relu d'un jeu, prêt pour le papier. */
export async function lireFicheJeu(tx: Tx, jeu: string): Promise<FicheVue | null> {
  const [g] = await tx.select({ titre: t.games.title, modele: t.games.templateSlug }).from(t.games).where(and(eq(t.games.id, jeu), eq(t.games.status, "pret"), isNull(t.games.deletedAt)));
  if (!g) return null;
  const v = t.gameVersions;
  const [version] = await tx.select({ id: v.id, contenu: v.content }).from(v).where(and(eq(v.gameId, jeu), isNotNull(v.validatedAt))).orderBy(desc(v.version)).limit(1);
  if (!version) return null;
  const l = await tx.select({ question: t.gameItems.prompt, reponse: reponseLue, choix: t.gameItems.choices, explication: t.gameItems.explanation }).from(t.gameItems).where(eq(t.gameItems.gameVersionId, version.id)).orderBy(asc(t.gameItems.position));
  const { grille, colonnes, carte, etals } = version.contenu;
  return {
    titre: g.titre,
    modele: g.modele as Modele,
    lignes: l.map((x) => ({ question: x.question, reponse: enTexte(x.reponse), choix: x.choix ?? undefined, explication: x.explication ?? undefined })),
    grille: typeof grille === "string" && typeof colonnes === "number" && colonnes > 0 ? { grille, colonnes } : undefined,
    cases: textes(carte),
    categories: textes(etals),
  };
}
