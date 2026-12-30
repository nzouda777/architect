import "server-only";
import { sql } from "drizzle-orm";
import type { Base, Tx } from "./connexion";
import type { COMPTEURS } from "./schema";

export type Compteur = (typeof COMPTEURS)[number];

/** Prend une unité du quota de la personne connectée, en une requête. Rend le total utilisé, ou `null` si la limite est atteinte. */
export async function consommerQuota(tx: Tx, q: { compteur: Compteur; periode: string; limite: number; quantite?: number }): Promise<number | null> {
  const r = await tx.execute<{ n: number | null }>(sql`select app.consommer_quota(${q.compteur}, ${q.periode}::date, ${q.limite}::int, ${q.quantite ?? 1}::int) as n`);
  return r.rows[0]?.n ?? null;
}

/** Rend ce qui a été pris : un échec ne consomme rien. */
export async function rendreQuota(tx: Tx, q: { userId: string; compteur: Compteur; periode: string; quantite?: number }): Promise<void> {
  await tx.execute(sql`select app.rendre_quota(${q.userId}::uuid, ${q.compteur}, ${q.periode}::date, ${q.quantite ?? 1}::int)`);
}

export interface Essai {
  autorise: boolean;
  reste: number;
  attendreSecondes: number;
}

/** Compte un essai. `cle` est déjà une empreinte HMAC. Socle de `limiter()` (`src/server/securite/limiter.ts`). */
export async function compterEssai(
  base: Pick<Base, "execute">,
  e: { action: string; cle: string; max: number; fenetreSecondes: number; blocageSecondes?: number; plafondSecondes?: number },
): Promise<Essai> {
  const r = await base.execute<{ autorise: boolean; reste: number; attendre_secondes: number }>(sql`
    select * from app.compter_essai(${e.action}, ${e.cle}, ${e.max}::int, make_interval(secs => ${e.fenetreSecondes}::int), make_interval(secs => ${e.blocageSecondes ?? e.fenetreSecondes}::int), make_interval(secs => ${e.plafondSecondes ?? 86_400}::int))`);
  const l = r.rows[0];
  if (!l) throw new Error("compter_essai n'a rien rendu");
  return { autorise: l.autorise, reste: l.reste, attendreSecondes: l.attendre_secondes };
}
