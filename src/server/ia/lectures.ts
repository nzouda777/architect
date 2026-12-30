import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { estType, type TypeJeu } from "@/ecrans/ia/contrats";
import type { MoteurVue } from "@/ecrans/ia/MoteurIA/MoteurIA";
import type { StudioIAVue } from "@/ecrans/ia/StudioIA/StudioIA";
import { t, type Tx } from "@/server/db";
import type { MaClasse } from "@/server/prof-a/commun";
import { classeVue, etatIA, type Acteur } from "./acteur";
import { lireCoursVue, listeCours } from "./cours";

// Ce que montrent les pages. `null` : ce cours n'existe pas, ou pas pour cette personne.

export const unType = (x: string | undefined): TypeJeu | undefined => (x && estType(x) ? x : undefined);

/** Sans cours demandé, le plus récent. Sans aucun cours, le formulaire. */
export async function moteur(tx: Tx, a: Acteur, voulu: { cours?: string; jeu?: TypeJeu; ajout?: boolean }, classe: MaClasse | undefined): Promise<MoteurVue | null> {
  const [ia, cartes] = [await etatIA(), await listeCours(tx, a.equipe ? null : a)];
  const id = voulu.ajout ? undefined : (voulu.cours ?? cartes[0]?.id);
  const cours = id ? await lireCoursVue(tx, a, id) : null;
  if (voulu.cours && !cours) return null;
  return { cartes, cours, type: voulu.jeu, ia, classe: classe ? classeVue(classe) : null };
}

export async function studioIA(tx: Tx, a: Acteur, voulu: { cours?: string; jeu?: TypeJeu }, classes: readonly MaClasse[]): Promise<StudioIAVue | null> {
  const cours = voulu.cours ? await lireCoursVue(tx, a, voulu.cours) : null;
  if (voulu.cours && !cours) return null;
  const l = t.lessons;
  const lecons = await tx.select({ id: l.id, titre: l.title, pages: l.pages }).from(l).where(and(isNull(l.ownerId), isNull(l.classId), eq(l.status, "visible"))).orderBy(asc(l.title)).limit(50);
  return {
    cours,
    texte: cours?.phrases.join("\n") ?? "",
    type: voulu.jeu ?? null,
    ia: await etatIA(),
    classes: classes.map(classeVue),
    lecons: lecons.filter((x) => x.pages.flat().length > 1).map((x) => ({ id: x.id, titre: x.titre, texte: x.pages.flat().join("\n") })),
  };
}
