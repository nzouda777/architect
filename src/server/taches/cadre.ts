import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { definirRoute } from "@/server/acces/cadre";
import { avecSysteme } from "@/server/db";

// Le cadre commun des tâches planifiées. Vercel appelle la route avec `CRON_SECRET`, parfois deux fois, parfois en retard :
// chaque tâche se relance donc sans doublon. `job_runs` garde une ligne par tâche et par période, et empêche deux passages en même temps.
// Une tâche utilise toujours l'heure vraie, jamais la date de démonstration.

/** Après ce délai, un passage resté « en cours » a été coupé : un autre peut le reprendre. Plus long que `maxDuration`. */
const ABANDON = "10 minutes";

export type Passage<T> = ({ etat: "fait" } & T) | { etat: "deja" };
/**
 * Joue `faire` une seule fois par période. `rejouable` : la tâche se refait sans dommage dans la même période (elle recalcule), mais jamais à deux en même temps.
 * Un échec laisse la période libre : le prochain appel recommence.
 */
export async function jouer<T extends object>(tache: string, periode: string, faire: () => Promise<T>, o: { rejouable?: boolean } = {}): Promise<Passage<T>> {
  const pris = await avecSysteme(`tâche ${tache}`, (tx) =>
    tx.execute<{ id: string }>(sql`
      insert into job_runs as j (job, period_key) values (${tache}, ${periode})
      on conflict (job, period_key) do update set status = 'en_cours', started_at = now(), finished_at = null
        where j.status = 'echec' or (j.status = 'fait' and ${o.rejouable ?? false}) or (j.status = 'en_cours' and j.started_at < now() - ${ABANDON}::interval)
      returning id`),
  );
  const id = pris.rows[0]?.id;
  if (!id) return { etat: "deja" };
  const finir = (statut: "fait" | "echec") => avecSysteme(`tâche ${tache}`, (tx) => tx.execute(sql`update job_runs set status = ${statut}, finished_at = now() where id = ${id}::uuid`));
  try {
    const r = await faire();
    await finir("fait");
    return { etat: "fait", ...r };
  } catch (e) {
    await finir("echec");
    throw e;
  }
}

/** La route d'une tâche. La réponse ne contient que des nombres. */
export const routeTache = <R extends object>(nom: string, operation: () => Promise<R>) =>
  definirRoute({
    nom: `taches.${nom}`,
    acces: { genre: "public", raison: "Tâche planifiée, protégée par CRON_SECRET" },
    tache: true,
    entree: z.object({}),
    limite: { action: "ecriture", cles: () => ({ session: `tache-${nom}` }) },
    operation,
  });
