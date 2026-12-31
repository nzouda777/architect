import "server-only";
import { and, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { messages } from "@/messages";
import { avecSysteme, t, type Tx } from "@/server/db";
import { cleRefus } from "@/server/fam/tournois";
import { instantLocal, momentLocal } from "@/server/temps-de-jeu";

// La vie d'un tournoi, heure par heure. Tout se déduit des parties enregistrées, jamais d'un score envoyé.
//   Début : le tournoi s'ouvre. Matin de la finale : les dix premiers de chaque ligue deviennent finalistes.
//   Fin : la ligue se ferme et un score douteux attend une personne.
//   Titre : seulement après qu'une personne a validé les finalistes. Personne n'est annoncé avant.

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "taches.ligues" });
const FINALISTES = 10;
const PAR_SEMAINE = 5;
const accordTournoi = sql`coalesce((select c.granted from consents c where c.student_id = e.student_id and c.scope = 'tournois' order by c.signed_at desc, c.id desc limit 1), false)`;

async function prevenir(tx: Tx, l: readonly { eleve: string; titre: string; ecran: string; cible: string; cle: string }[]): Promise<void> {
  if (l.length) await tx.insert(t.notifications).values(l.map((x) => ({ studentId: x.eleve, kind: "ligue" as const, title: x.titre, screen: x.ecran, targetId: x.cible, dedupeKey: x.cle }))).onConflictDoNothing({ target: t.notifications.dedupeKey });
}

/** Les cinq meilleures parties de chaque semaine, depuis le début du tournoi jusqu'au matin de la finale : la même règle que le classement montré. */
async function nommerFinalistes(tx: Tx, maintenant: Date): Promise<number> {
  const x = t.tournaments;
  const matin = instantLocal(momentLocal(maintenant).jour, 0);
  const demain = new Date(maintenant.getTime() + 86_400_000);
  const jours = await tx.select({ id: x.id, nom: x.name, debut: x.startsAt, finale: x.finalAt }).from(x).where(and(eq(x.status, "ouvert"), isNull(x.classId), gt(x.finalAt, maintenant), lte(x.finalAt, demain)));
  let n = 0;
  for (const f of jours) {
    if (!f.finale || momentLocal(f.finale).jour !== momentLocal(maintenant).jour) continue;
    for (const { id: ligue } of await tx.select({ id: t.leagues.id }).from(t.leagues).where(eq(t.leagues.tournamentId, f.id))) {
      // Un seul choix par ligue : un passage de plus ne remplace personne.
      const deja = await tx.select({ id: t.tournamentEntries.id }).from(t.tournamentEntries).where(and(eq(t.tournamentEntries.leagueId, ligue), eq(t.tournamentEntries.finalist, true))).limit(1);
      if (deja.length) continue;
      const l = await tx.execute<{ id: string; eleve: string }>(sql`
        with parties as (
          select e.id, e.student_id, a.points, a.finished_at, row_number() over (partition by e.id, date_trunc('week', a.finished_at at time zone 'America/Toronto') order by a.points desc, a.finished_at) as rang
          from tournament_entries e join attempts a on a.tournament_id = ${f.id}::uuid and a.student_id = e.student_id
          where e.league_id = ${ligue}::uuid and e.check_status <> 'refuse' and a.status = 'terminee' and a.check_status <> 'refuse' and a.finished_at >= ${f.debut.toISOString()}::timestamptz and a.finished_at < ${matin.toISOString()}::timestamptz and ${accordTournoi})
        select p.id, p.student_id as eleve from parties p where p.rang <= ${PAR_SEMAINE} group by 1, 2 order by sum(p.points) desc, max(p.finished_at), p.id limit ${FINALISTES}`);
      if (!l.rows.length) continue;
      await tx.update(t.tournamentEntries).set({ finalist: true }).where(inArray(t.tournamentEntries.id, l.rows.map((r) => r.id)));
      await prevenir(tx, l.rows.map((r) => ({ eleve: r.eleve, titre: texte("finaliste", { tournoi: f.nom }), ecran: "ElvFinale", cible: ligue, cle: `finale:${ligue}:${r.eleve}` })));
      n += l.rows.length;
    }
  }
  return n;
}

async function fermer(tx: Tx, maintenant: Date): Promise<number> {
  const x = t.tournaments;
  const finis = await tx.update(x).set({ status: "termine" }).where(and(eq(x.status, "ouvert"), lte(x.endsAt, maintenant))).returning({ id: x.id });
  if (finis.length)
    await tx.execute(sql`
      update tournament_entries e set check_status = 'a_verifier', check_reason = 'score_inhabituel' from leagues l
      where l.id = e.league_id and l.tournament_id = any(${`{${finis.map((f) => f.id).join(",")}}`}::uuid[]) and e.check_status = 'ok'
        and exists (select 1 from attempts a where a.tournament_id = l.tournament_id and a.student_id = e.student_id and a.check_status = 'a_verifier')`);
  return finis.length;
}

/** « janvier 2027 » : le titre gagné à la finale du 31 décembre se porte le mois suivant. */
function moisDuTitre(finale: Date): string {
  const [a, m] = momentLocal(finale).jour.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("fr-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(a, m, 15)));
}
/** Le meilleur score de la finale, puis la partie la plus courte. Tous les finalistes qui ont joué doivent avoir été vus par une personne. */
async function remettreTitres(tx: Tx): Promise<number> {
  const r = await tx.execute<{ tournoi: string; nom: string; finale: string; eleve: string; ligue: string }>(sql`
    with jeu as (
      select x.id as tournoi, x.name as nom, x.final_at as finale, l.id as ligue, e.student_id, e.check_status, ${accordTournoi} as accord, max(a.points) as points, min(a.duration_seconds) as duree
      from tournaments x join leagues l on l.tournament_id = x.id join tournament_entries e on e.league_id = l.id and e.finalist
      join attempts a on a.tournament_id = x.id and a.student_id = e.student_id and a.status = 'terminee' and a.check_status <> 'refuse' and a.started_at >= x.final_at and a.started_at < x.ends_at
      where x.status = 'termine' and x.class_id is null and x.final_at is not null and x.ends_at > now() - interval '60 days'
      group by x.id, l.id, e.id
    ), rangs as (
      select j.*, rank() over (partition by j.ligue order by (j.check_status = 'valide' and j.accord) desc, j.points desc, j.duree nulls last) as rang, bool_and(j.check_status in ('valide', 'refuse') or not j.accord) over (partition by j.ligue) as vus from jeu j
    )
    select tournoi, nom, finale::text, student_id as eleve, ligue from rangs where vus and rang = 1 and check_status = 'valide' and accord`);
  let n = 0;
  for (const g of r.rows) {
    const label = texte("titre", { tournoi: g.nom });
    const ajoute = await tx.insert(t.titles).values({ studentId: g.eleve, tournamentId: g.tournoi, label, period: moisDuTitre(new Date(g.finale)) }).onConflictDoNothing({ target: [t.titles.studentId, t.titles.label, t.titles.period] }).returning({ id: t.titles.id });
    n += ajoute.length;
    await prevenir(tx, [{ eleve: g.eleve, titre: label, ecran: "ElvTitre", cible: g.tournoi, cle: `titre:${g.ligue}:${g.eleve}` }]);
  }
  return n;
}

/**
 * Un score refusé s'apprend, et se conteste. L'élève reçoit une nouvelle sans détail : les mots sont sur l'écran du tournoi.
 * Chaque parent reçoit la sienne : son délai de sept jours part de là. Une décision levée retire l'avis, et une nouvelle décision repart de zéro.
 */
async function prevenirRefus(tx: Tx): Promise<number> {
  const r = await tx.execute<{ inscription: string; eleve: string; tournoi: string; id: string; nom: string }>(sql`
    select e.id as inscription, e.student_id as eleve, x.id, x.name as nom from tournament_entries e join leagues l on l.id = e.league_id join tournaments x on x.id = l.tournament_id
    where e.check_status = 'refuse' and x.ends_at > now() - interval '60 days'`);
  let n = 0;
  for (const y of r.rows) {
    const parents = await tx.select({ id: t.guardianships.userId }).from(t.guardianships).where(eq(t.guardianships.studentId, y.eleve));
    const faits = await tx
      .insert(t.notifications)
      .values([
        { studentId: y.eleve, kind: "ligue" as const, title: texte("refusEleve", { tournoi: y.nom }), screen: "ElvTournoi", targetId: y.id, dedupeKey: cleRefus(y.inscription, y.eleve) },
        ...parents.map((p) => ({ userId: p.id, kind: "ligue" as const, title: texte("refusParent"), screen: "FamDonnees", targetId: y.eleve, dedupeKey: cleRefus(y.inscription, p.id) })),
      ])
      .onConflictDoNothing({ target: t.notifications.dedupeKey })
      .returning({ id: t.notifications.id });
    n += faits.length;
  }
  // Un seul passage sur les nouvelles, puis une inscription par sa clé primaire. `case` contrôle la forme avant de convertir : une clé mal formée est ignorée, elle n'arrête pas la tâche.
  await tx.execute(sql`
    with avis as materialized (
      select n.id, case when n.dedupe_key ~ '^refus:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}:' then split_part(n.dedupe_key, ':', 2)::uuid end as inscription
      from notifications n where n.kind = 'ligue' and n.dedupe_key like 'refus:%')
    delete from notifications n using avis a, tournament_entries e where n.id = a.id and e.id = a.inscription and e.check_status <> 'refuse'`);
  return n;
}

export const suivreLigues = (maintenant: Date) =>
  avecSysteme("ouverture et clôture des ligues", async (tx) => {
    const x = t.tournaments;
    const ouverts = await tx.update(x).set({ status: "ouvert" }).where(and(eq(x.status, "programme"), lte(x.startsAt, maintenant))).returning({ id: x.id });
    return { ouverts: ouverts.length, finalistes: await nommerFinalistes(tx, maintenant), fermes: await fermer(tx, maintenant), titres: await remettreTitres(tx), refus: await prevenirRefus(tx) };
  });
