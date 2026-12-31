import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { DonneesMaison } from "@/ecrans/eleve/ElvMaison/ElvMaison";
import { DECORS, type Decor, type Decors } from "@/ecrans/eleve/MaisonDecors";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { lireEleve, type Qui } from "./commun";
import { lireBriques } from "./niveau";
import { titreDuMois } from "./titres";

// La maison. Une brique se gagne en jouant et se dépense ici, jamais avec de l'argent.

const pour = <V>(f: (d: Decor) => V) => Object.fromEntries(DECORS.map((d) => [d, f(d)])) as Record<Decor, V>;

export async function lireMaison(tx: Tx, qui: Qui): Promise<DonneesMaison> {
  const { prenom, niveau, personnage } = await lireEleve(tx, qui);
  const { solde, encore } = await lireBriques(tx, qui.eleveId);
  const h = t.houseItems;
  const miens = new Map((await tx.select({ slug: h.itemSlug, pose: h.placed }).from(h).where(eq(h.studentId, qui.eleveId))).map((x) => [x.slug, x.pose]));
  const c = t.houseCatalog;
  const prix = new Map((await tx.select({ slug: c.slug, prix: c.bricks }).from(c).where(eq(c.active, true))).map((x) => [x.slug, x.prix]));
  const decors: Decors = pour((d) => miens.get(d) === true);
  return { eleve: { prenom, niveau, personnage }, briques: solde, encore, decors, reel: { aMoi: pour((d) => miens.has(d)), prix: pour((d) => prix.get(d) ?? null), titre: await titreDuMois(tx, qui.eleveId, maintenant()) } };
}

/**
 * La base verrouille la ligne de l'élève, relit le solde et le prix, puis écrit le décor et sa dépense ensemble.
 * Deux achats en même temps passent donc l'un après l'autre : le solde ne devient jamais négatif.
 */
export async function acheter(tx: Tx, decor: Decor): Promise<{ etat: "achete" | "deja_achete" | "pas_assez" | "inconnu"; briques: number }> {
  const r = await tx.execute<{ resultat: "achete" | "deja_achete" | "pas_assez" | "inconnu"; briques: number }>(sql`select resultat, briques from app.acheter_decor(${decor})`);
  const x = r.rows[0];
  if (!x) throw new Error("Achat sans élève");
  return { etat: x.resultat, briques: x.briques };
}

/** Faux : ce décor n'est pas à l'élève. */
export async function poser(tx: Tx, { eleveId }: Qui, decor: Decor, pose: boolean): Promise<boolean> {
  const h = t.houseItems;
  return (await tx.update(h).set({ placed: pose }).where(and(eq(h.studentId, eleveId), eq(h.itemSlug, decor))).returning({ id: h.id })).length > 0;
}
