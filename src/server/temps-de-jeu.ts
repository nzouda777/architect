import "server-only";
import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";
import { maintenant as heureDuServeur } from "@/server/horloge";
import { debutFenetre, decider, momentLocal, type DroitDeJouer, type Limites, type MomentLocal } from "@/temps-de-jeu";

// Un élève peut-il jouer maintenant ? La réponse vient d'ici, jamais du navigateur. L'espace élève et le moteur de parties l'appellent.
// Les jours et les heures sont ceux de Toronto, même la nuit du changement d'heure.

export * from "@/temps-de-jeu";

export async function lireLimites(tx: Tx, eleveId: string): Promise<Limites | null> {
  const [l] = await tx.select().from(t.playLimits).where(eq(t.playLimits.studentId, eleveId));
  return l ? { ecole: l.schoolDayMinutes, fin: l.weekendMinutes, avant: l.notBefore?.slice(0, 5) ?? null, apres: l.notAfter?.slice(0, 5) ?? null, bonusLe: l.bonusOn, bonus: l.bonusMinutes } : null;
}

/** Jeux faits à la maison seulement. Un jeu donné par l'école porte sa classe : il ne compte pas. */
export async function minutesJouees(tx: Tx, eleveId: string, m: MomentLocal): Promise<number> {
  const p = t.playTime;
  const [r] = await tx.select({ n: sql<number>`coalesce(sum(${p.minutes}), 0)::int` }).from(p).where(and(eq(p.studentId, eleveId), eq(p.activity, "jeu"), isNull(p.classId), gte(p.day, debutFenetre(m)), lte(p.day, m.jour)));
  return r?.n ?? 0;
}

/**
 * Cet élève peut-il jouer maintenant ? À appeler avec `avecEleve`, ou avec l'identité d'un de ses parents.
 * `devoir` : le jeu est un devoir ouvert donné par sa classe. Un devoir n'est jamais bloqué. L'appelant l'a vérifié dans `assignment_targets`.
 */
export async function peutJouer(tx: Tx, eleveId: string, o: { devoir?: boolean; maintenant?: Date } = {}): Promise<DroitDeJouer> {
  if (o.devoir) return { peut: true, reste: null, jusqua: null };
  const limites = await lireLimites(tx, eleveId);
  if (!limites) return { peut: true, reste: null, jusqua: null };
  const ici = o.maintenant ?? heureDuServeur();
  return decider(limites, await minutesJouees(tx, eleveId, momentLocal(ici)), ici);
}
