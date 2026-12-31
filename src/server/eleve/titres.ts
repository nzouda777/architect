import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";
import { momentLocal } from "@/server/temps-de-jeu";

/**
 * Titres des jeux que cet élève a joués, même un jeu privé de son enseignante ou retiré depuis. Le titre, jamais le contenu ni l'auteur.
 * À appeler avec `avecEleve`, ou avec l'identité d'un de ses parents : pour toute autre personne, la base ne rend rien.
 */
export async function titresJoues(tx: Tx, eleveId: string): Promise<Map<string, string>> {
  const r = await tx.execute<{ jeu: string; titre: string }>(sql`select jeu, titre from app.titres_joues(${eleveId}::uuid)`);
  return new Map(r.rows.map((x) => [x.jeu, x.titre]));
}

/** « janvier 2027 » : la même forme que `titles.period`, écrite par la tâche des ligues. */
export function moisCourant(ici: Date): string {
  const [a, m] = momentLocal(ici).jour.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m - 1, 15)));
}
/** Un titre de tournoi se porte un mois sur la maison. Il reste ensuite dans la base, sans être retiré sous les yeux de l'élève. */
export async function titreDuMois(tx: Tx, eleveId: string, ici: Date): Promise<string | null> {
  const x = t.titles;
  const [r] = await tx.select({ label: x.label }).from(x).where(and(eq(x.studentId, eleveId), eq(x.period, moisCourant(ici)))).orderBy(desc(x.awardedAt)).limit(1);
  return r?.label ?? null;
}
