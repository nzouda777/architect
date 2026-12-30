import "server-only";
import { sql } from "drizzle-orm";
import { avecSysteme } from "@/server/db";
import { QUESTIONS_MIN } from "@/server/taches/reponses";
import type { Suite } from "./parties";

// Ce qu'un élève n'a pas le droit d'écrire lui-même : son temps de jeu et ses notions. Le serveur l'écrit après la partie.

/** Quatre semaines, comme les phrases de Suivi. */
const JOURS = 28;

export async function suivre(eleve: string, { minutes, finie }: Suite): Promise<void> {
  if (minutes) {
    await avecSysteme("temps de jeu d'une partie", (tx) =>
      tx.execute(sql`
        insert into play_time (student_id, day, class_id, activity, minutes) values (${eleve}::uuid, ${minutes.jour}::date, ${minutes.classe}::uuid, 'jeu', ${minutes.plus})
        on conflict (student_id, day, class_id, activity) do update set minutes = least(1440, play_time.minutes + excluded.minutes)`),
    );
  }
  if (finie) {
    // Réussite du premier coup sur cette notion, en classe ou à la maison. Sous cinq questions, un pourcentage ne dit rien.
    await avecSysteme("notion après une partie", (tx) =>
      tx.execute(sql`
        insert into skill_progress (student_id, skill_slug, class_id, percent, updated_at)
        select a.student_id, g.skill_slug, a.class_id, round(100.0 * count(*) filter (where e.correct) / count(*))::smallint, now()
        from attempts a join games g on g.id = a.game_id join attempt_events e on e.attempt_id = a.id
        where a.student_id = ${eleve}::uuid and a.class_id is not distinct from ${finie.classe}::uuid and a.context <> 'tournoi' and a.check_status <> 'refuse'
          and a.started_at > now() - make_interval(days => ${JOURS}) and g.skill_slug = (select skill_slug from games where id = ${finie.jeu}::uuid)
          and e.kind = 'reponse' and e.first_try and e.correct is not null
        group by 1, 2, 3 having count(*) >= ${QUESTIONS_MIN}
        on conflict (student_id, skill_slug, class_id) do update set percent = excluded.percent, updated_at = excluded.updated_at`),
    );
  }
}
