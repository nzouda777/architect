import "server-only";
import { sql } from "drizzle-orm";
import type { Tx } from "@/server/db";

/** Ce qu'un élève a vraiment répondu sur une notion, pendant une période. */
export interface Reponses {
  eleve: string;
  /** `null` : à la maison et en classe, ensemble. */
  classe: string | null;
  notion: string;
  nom: string;
  /** Réponses justes du premier coup. */
  justes: number;
  /** Questions tentées. */
  total: number;
}
/** Sous cinq questions, un pourcentage ne dit rien. */
export const QUESTIONS_MIN = 5;
/** Les mêmes seuils que les écrans : sous 50 % la notion bloque, à partir de 75 % elle est acquise. */
export const BLOQUE = 50;
export const ACQUIS = 75;
export const taux = (r: Pick<Reponses, "justes" | "total">) => (r.justes * 100) / r.total;

/** Compte les gestes enregistrés, partie par partie. Une partie refusée après contrôle ne compte pas. `parClasse` : seulement le travail de classe. */
export async function lireReponses(tx: Tx, eleves: readonly string[], debut: Date, fin: Date, parClasse: boolean): Promise<Reponses[]> {
  if (!eleves.length) return [];
  const r = await tx.execute<Reponses & Record<string, unknown>>(sql`
    select a.student_id as eleve, ${parClasse ? sql`a.class_id` : sql`null::uuid`} as classe, g.skill_slug as notion, s.name as nom,
      count(*) filter (where e.correct)::int as justes, count(*)::int as total
    from attempts a join attempt_events e on e.attempt_id = a.id join games g on g.id = a.game_id join skills s on s.slug = g.skill_slug
    where a.student_id = any(${`{${eleves.join(",")}}`}::uuid[]) and a.started_at >= ${debut.toISOString()}::timestamptz and a.started_at < ${fin.toISOString()}::timestamptz
      and a.check_status <> 'refuse' and e.kind = 'reponse' and e.first_try and e.correct is not null
      ${parClasse ? sql`and a.class_id is not null and a.context = 'classe'` : sql``}
    group by 1, 2, 3, 4, s.position order by 1, 2, s.position`);
  return r.rows;
}
