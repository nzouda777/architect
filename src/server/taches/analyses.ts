import "server-only";
import { inArray, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { messages } from "@/messages";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { decalerJour, instantLocal, lundiDe, momentLocal } from "@/server/temps-de-jeu";
import { ACQUIS, BLOQUE, lireReponses, QUESTIONS_MIN, taux, type Reponses } from "./reponses";

// « Ce qui bloque » (Suivi, PrfFiche) : une phrase par élève et par classe, tirée de ses réponses en classe des 28 derniers jours.
// Des règles simples, sans IA. Chaque phrase montre ses chiffres : l'enseignant peut la vérifier et ne pas être d'accord.
//   1. La notion la plus faible sous 50 %, avec la question la plus souvent ratée si elle l'a été au moins deux fois.
//   2. Sinon, la plus faible sous 75 %.
//   3. Sinon, rien ne bloque.
//   Moins de cinq questions sur une notion : elle ne compte pas. Aucune notion à lire : aucune phrase, et l'ancienne s'efface.
// Un élève dont le parent refuse le partage n'est pas analysé, et ses anciennes phrases s'effacent.

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "taches.analyses" });
const JOURS = 28;
const PAQUET = 200;
const RATEE_MIN = 2;

export function ecrirePhrase(reponses: readonly Reponses[], ratee: (notion: string) => string | undefined): string | null {
  const ordre = reponses.filter((r) => r.total >= QUESTIONS_MIN).toSorted((a, b) => taux(a) - taux(b) || b.total - a.total);
  const pire = ordre[0];
  if (!pire) return null;
  if (taux(pire) >= ACQUIS) return texte("rien");
  const chiffres = { notion: pire.nom, justes: pire.justes, total: pire.total };
  if (taux(pire) >= BLOQUE) return texte("fragile", chiffres);
  const question = ratee(pire.notion)?.replace(/\s+/g, " ").trim();
  return [texte("bloque", chiffres), question ? texte("erreur", { question: question.length > 120 ? `${question.slice(0, 119)}…` : question }) : null].filter(Boolean).join(" ");
}

interface Inscrit extends Record<string, unknown> {
  eleve: string;
  classe: string;
}
/** La question la plus ratée du premier coup, par élève, classe et notion. À égalité, la plus récente. */
async function rateesDe(tx: Tx, eleves: readonly string[], debut: Date, fin: Date) {
  const r = await tx.execute<{ eleve: string; classe: string; notion: string; question: string }>(sql`
    select distinct on (1, 2, 3) x.eleve, x.classe, x.notion, x.question from (
      select a.student_id as eleve, a.class_id as classe, g.skill_slug as notion, i.prompt as question, count(*) as n, max(e.created_at) as le
      from attempts a join attempt_events e on e.attempt_id = a.id join games g on g.id = a.game_id join game_items i on i.id = e.game_item_id
      where a.student_id = any(${`{${eleves.join(",")}}`}::uuid[]) and a.class_id is not null and a.context = 'classe' and a.check_status <> 'refuse' and g.skill_slug is not null
        and a.started_at >= ${debut.toISOString()}::timestamptz and a.started_at < ${fin.toISOString()}::timestamptz and e.kind = 'reponse' and e.first_try and not e.correct
      group by 1, 2, 3, 4 having count(*) >= ${RATEE_MIN}) x
    order by 1, 2, 3, x.n desc, x.le desc`);
  return new Map(r.rows.map((x) => [`${x.eleve}|${x.classe}|${x.notion}`, x.question]));
}

/** Un point par semaine dans la courbe de progrès : la semaine en cours se met à jour, les semaines finies ne bougent plus. */
const noterSemaine = (tx: Tx, semaine: string) =>
  tx.execute(sql`
    insert into skill_history (student_id, skill_slug, class_id, week_start, percent)
    select p.student_id, p.skill_slug, p.class_id, ${semaine}::date, round(avg(p.percent))::smallint from skill_progress p
    where exists (select 1 from skill_progress r where r.student_id = p.student_id and r.class_id is not distinct from p.class_id and r.updated_at >= ${instantLocal(semaine, 0).toISOString()}::timestamptz)
    group by grouping sets ((p.student_id, p.skill_slug, p.class_id), (p.student_id, p.class_id))
    on conflict (student_id, skill_slug, class_id, week_start) do update set percent = excluded.percent where skill_history.percent <> excluded.percent`);

export async function analyser(maintenant: Date) {
  const { jour } = momentLocal(maintenant);
  const [debut, fin] = [instantLocal(decalerJour(jour, -JOURS), 0), maintenant];
  const n = { analyses: 0, phrases: 0, effacees: 0 };
  let apres = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const paquet = await avecSysteme("analyse des réponses de classe", async (tx) => {
      const l = (await tx.execute<Inscrit & { partage: boolean }>(sql`
        with e as (select distinct i.student_id from enrollments i where i.left_at is null and i.student_id > ${apres}::uuid order by 1 limit ${PAQUET})
        select i.student_id as eleve, i.class_id as classe,
          coalesce((select c.granted from consents c where c.student_id = i.student_id and c.scope = 'partage' order by c.signed_at desc, c.id desc limit 1), false) as partage
        from e join enrollments i on i.student_id = e.student_id and i.left_at is null join students s on s.id = e.student_id order by 1, 2`)).rows;
      if (!l.length) return null;
      const oui = l.filter((x) => x.partage);
      const eleves = [...new Set(oui.map((x) => x.eleve))];
      const reponses = await lireReponses(tx, eleves, debut, fin, true);
      const ratees = eleves.length ? await rateesDe(tx, eleves, debut, fin) : new Map<string, string>();
      const phrases = oui.flatMap((x) => {
        const body = ecrirePhrase(reponses.filter((r) => r.eleve === x.eleve && r.classe === x.classe), (notion) => ratees.get(`${x.eleve}|${x.classe}|${notion}`));
        return body ? [{ id: uuidV7(), studentId: x.eleve, classId: x.classe, body }] : [];
      });
      const s = t.studentInsights;
      const ecrites = phrases.length ? await tx.insert(s).values(phrases).onConflictDoUpdate({ target: [s.studentId, s.classId], set: { body: sql`excluded.body`, updatedAt: new Date() }, setWhere: sql`${s.body} <> excluded.body` }).returning({ id: s.id }) : [];
      const gardees = new Set(phrases.map((x) => `${x.studentId}|${x.classId}`));
      const la = await tx.select({ id: s.id, eleve: s.studentId, classe: s.classId }).from(s).where(inArray(s.studentId, [...new Set(l.map((x) => x.eleve))]));
      const vieilles = la.filter((x) => !gardees.has(`${x.eleve}|${x.classe}`)).map((x) => x.id);
      if (vieilles.length) await tx.delete(s).where(inArray(s.id, vieilles));
      return { dernier: l.at(-1)!.eleve, analyses: eleves.length, phrases: ecrites.length, effacees: vieilles.length };
    });
    if (!paquet) break;
    apres = paquet.dernier;
    n.analyses += paquet.analyses;
    n.phrases += paquet.phrases;
    n.effacees += paquet.effacees;
  }
  await avecSysteme("courbe de progrès de la semaine", (tx) => noterSemaine(tx, lundiDe(maintenant)));
  return n;
}
