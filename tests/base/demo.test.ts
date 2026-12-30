import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { lireBriques } from "@/server/eleve/niveau";
import * as t from "@/server/db/schema";
import { DEMO_MAINTENANT, semer } from "@/server/db/demo";
import { c, e, ec, u } from "@/server/db/demo/personnes";

// Les chiffres des maquettes, relus dans la base de démonstration après deux passages du script.
let client: Client;
const comptes = async () => {
  const tables = await client.query<{ relname: string }>("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1");
  const r: Record<string, number> = {};
  for (const { relname } of tables.rows) r[relname] = (await client.query<{ n: number }>(`select count(*)::int as n from "${relname}"`)).rows[0]!.n;
  return r;
};
const une = async (requete: string, valeurs: unknown[] = []) => (await client.query<Record<string, unknown>>(requete, valeurs)).rows[0];
const toutes = async (requete: string, valeurs: unknown[] = []) => (await client.query<Record<string, unknown>>(requete, valeurs)).rows;
let premier: Record<string, number>;

beforeAll(async () => {
  client = new Client({ connectionString: inject("demo").DATABASE_URL_DIRECT });
  await client.connect();
  const db = drizzle(client, { schema: t });
  await db.transaction((tx) => semer(tx));
  premier = await comptes();
  await db.transaction((tx) => semer(tx));
});
afterAll(() => client.end());

describe("démonstration", () => {
  it("se relance sans rien doubler", async () => {
    expect(await comptes()).toEqual(premier);
  });

  it("n'a que des courriels en @exemple.ca", async () => {
    expect(await toutes("select email from users where email not like '%@exemple.ca'")).toEqual([]);
    expect(await toutes("select contact_email from support_tickets where contact_email not like '%@exemple.ca'")).toEqual([]);
  });

  it("École des Érables : 340 élèves, 312 accords reçus, 21 en attente, 7 refus", async () => {
    expect(await une(
      `with s as (select id from students where school_id = $1),
            dernier as (select distinct on (c.student_id) c.student_id, c.granted, v.version from consents c join consent_versions v on v.id = c.version_id
                        where c.scope = 'compte' and c.student_id in (select id from s) order by c.student_id, c.signed_at desc)
       select (select count(*)::int from s) as eleves, count(*) filter (where granted and version = 2)::int as recus, count(*) filter (where not granted)::int as refus,
              (select count(*)::int from consent_requests where status = 'envoyee' and student_id in (select id from s)) as attente from dernier`, [ec("erables")],
    )).toEqual({ eleves: 340, recus: 312, attente: 21, refus: 7 });
  });

  it("4e A : 28 élèves, 25 accords, 6 élèves sous 50 % en fractions", async () => {
    expect(await une("select count(*)::int as n from enrollments where class_id = $1 and left_at is null", [c("4e A")])).toEqual({ n: 28 });
    expect(await une("select count(distinct x.student_id)::int as n from consents x join enrollments i on i.student_id = x.student_id join consent_versions v on v.id = x.version_id where i.class_id = $1 and x.scope = 'compte' and x.granted and v.version = 2", [c("4e A")])).toEqual({ n: 25 });
    expect(await une("select count(*)::int as n from skill_progress where class_id = $1 and skill_slug = 'fractions' and percent < 50", [c("4e A")])).toEqual({ n: 6 });
  });

  it("école : 18 enseignants dont 2 invités, 41 minutes par élève", async () => {
    expect(await une("select count(*)::int as total, count(*) filter (where status = 'invite')::int as invites from memberships where school_id = $1 and role = 'enseignant'", [ec("erables")])).toEqual({ total: 18, invites: 2 });
    const [direction] = await toutes("select user_id from memberships where school_id = $1 and role = 'direction' and status = 'actif' limit 1", [ec("erables")]);
    await client.query("begin");
    await client.query("select set_config('app.acteur', 'adulte', true), set_config('app.espace', 'ecole', true), set_config('app.identite', $1, true)", [direction!.user_id]);
    expect(await une("select minutes_par_eleve as minutes, eleves::int, accords_recus::int as recus from app.ecole_synthese($1, '2026-12-21', '2026-12-29T15:00:00Z')", [ec("erables")])).toEqual({ minutes: 41, eleves: 340, recus: 312 });
    // EcoRapport et EcoAccueil, comme l'école les lit : sans les élèves qui ne partagent pas.
    const r = await toutes("select notion, pourcentage as n from app.ecole_rapport($1) where annee = 4 and notion in ('vocabulaire','lecture','calcul','accord_verbe','fractions')", [ec("erables")]);
    await client.query("rollback");
    expect(Object.fromEntries(r.map((x) => [x.notion, x.n]))).toEqual({ vocabulaire: 81, lecture: 74, calcul: 72, accord_verbe: 58, fractions: 52 });
  });

  it("moyennes de 4e année : 81, 74, 72, 58, 52", async () => {
    const r = await toutes("select p.skill_slug as notion, round(avg(p.percent))::int as moyenne from skill_progress p join students s on s.id = p.student_id where s.grade = 4 and p.skill_slug in ('vocabulaire','lecture','calcul','accord_verbe','fractions') group by 1");
    expect(Object.fromEntries(r.map((x) => [x.notion, x.moyenne]))).toEqual({ vocabulaire: 81, lecture: 74, calcul: 72, accord_verbe: 58, fractions: 52 });
  });

  it("défi de l'eau : 19 sur 28, 76 %, 7 élèves à aider ; buée 42 %, neige 68 %, jus 95 %", async () => {
    const defi = "(select id from assignments where class_id = $1 and title = 'Trier les états de l''eau' and status = 'ouvert')";
    expect(await une(`select count(*)::int as cibles, count(completed_at)::int as finis from assignment_targets where assignment_id = ${defi}`, [c("4e A")])).toEqual({ cibles: 28, finis: 19 });
    expect(await une(`select round(100.0 * sum(first_try_correct) / sum(item_count))::int as moyenne, count(*) filter (where first_try_correct * 2 < item_count)::int as a_aider, round(avg(duration_seconds) / 60)::int as minutes from attempts where assignment_id = ${defi}`, [c("4e A")])).toEqual({ moyenne: 76, a_aider: 7, minutes: 8 });
    const r = await toutes(`select i.prompt, round(100.0 * count(*) filter (where g.correct) / count(*))::int as pc from attempt_events g join attempts a on a.id = g.attempt_id join game_items i on i.id = g.game_item_id where a.assignment_id = ${defi} and g.first_try and i.prompt in ('Buée','Neige','Jus') group by 1`, [c("4e A")]);
    expect(Object.fromEntries(r.map((x) => [x.prompt, x.pc]))).toEqual({ "Buée": 42, Neige: 68, Jus: 95 });
  });

  it("autres défis : 25 sur 28, 19 sur 28, 12 textes à lire", async () => {
    const r = await toutes("select a.title, count(x.completed_at)::int as finis from assignments a join assignment_targets x on x.assignment_id = a.id where a.class_id = $1 and a.title in ('Les mots de la forêt','Trouver le mot') group by 1", [c("4e A")]);
    expect(Object.fromEntries(r.map((x) => [x.title, x.finis]))).toEqual({ "Les mots de la forêt": 25, "Trouver le mot": 19 });
    expect(await une("select count(*)::int as n from submissions where status = 'rendu'")).toEqual({ n: 12 });
  });

  it("Naomi : 340 briques, 6 défis sur 7, 110 minutes de jeu dont 40 en classe", async () => {
    expect(await une("select sum(delta)::int as n from brick_ledger where student_id = $1", [e("naomi")])).toEqual({ n: 340 });
    // Niveau 4, encore 60 briques : le niveau se compte sur les briques gagnées.
    expect(await lireBriques(drizzle(client, { schema: t }) as never, e("naomi"))).toMatchObject({ solde: 340, gagnees: 340, niveau: 4, encore: 60 });
    expect(await une("select sum(minutes)::int as total, sum(minutes) filter (where class_id is not null)::int as classe from play_time where student_id = $1 and activity = 'jeu'", [e("naomi")])).toEqual({ total: 110, classe: 40 });
    expect(await une("select count(x.completed_at)::int as finis, count(*)::int as total from assignment_targets x join assignments a on a.id = x.assignment_id where x.student_id = $1 and a.status <> 'programme'", [e("naomi")])).toEqual({ finis: 6, total: 7 });
  });

  it("ligue : 290, 275, 260, 245, 230, 215, et 8 finalistes prêts sur 10", async () => {
    const r = await toutes(
      `select n.pseudo, (select sum(p)::int from (select a.points as p from attempts a where a.student_id = n.student_id and a.tournament_id = l.tournament_id order by a.points desc limit 5) m) as points
       from tournament_entries n join leagues l on l.id = n.league_id where l.grade = 4 order by 2 desc limit 6`);
    expect(r.map((x) => [x.pseudo, x.points])).toEqual([["Castor12", 290], ["Étoile7", 275], ["Érable", 260], ["Renard-des-neiges", 245], ["Comète", 230], ["Caribou", 215]]);
    expect(await une("select count(*)::int as finalistes, count(ready_at)::int as prets from tournament_entries where finalist")).toEqual({ finalistes: 10, prets: 8 });
  });

  it("paiements : 8,04 $, 10,34 $ et 1 954,58 $", async () => {
    const r = await toutes("select number, total_cents from invoices where number in ('ARC-2026-01482','ARC-2026-01481','ARC-E-0148') order by 1");
    expect(r.map((x) => [x.number, x.total_cents])).toEqual([["ARC-2026-01481", 1034], ["ARC-2026-01482", 804], ["ARC-E-0148", 195_458]]);
    expect(await une("select used from usage_counters where user_id = $1", [u("melanie.gagnon")])).toEqual({ used: 23 });
  });

  it("connexions sur 24 h : 1 284 réussies, 37 échecs, 2 blocages, 11 adresses temporaires", async () => {
    expect(await une(
      `select count(*) filter (where outcome = 'reussi')::int as reussies, count(*) filter (where outcome <> 'reussi')::int as echecs, count(*) filter (where outcome = 'bloque')::int as bloques,
              count(*) filter (where reason = 'domaine_refuse')::int as temporaires from auth_events where created_at > $1::timestamptz - interval '24 hours' and created_at <= $1::timestamptz`, [DEMO_MAINTENANT],
    )).toEqual({ reussies: 1284, echecs: 37, bloques: 2, temporaires: 11 });
  });

  it("administration : 12 jeux à relire, 3 signalements, 5 demandes ouvertes", async () => {
    expect(await une("select (select count(*)::int from library_items where status = 'en_attente') as relire, (select count(*)::int from reports where status = 'ouvert') as signales, (select count(*)::int from support_tickets where status <> 'resolu') as aide")).toEqual({ relire: 12, signales: 3, aide: 5 });
  });

  it("administration : 4 600 parties le 25 décembre, le plus haut du mois", async () => {
    expect(await une("select day::text as jour, value::int as parties from metrics_daily where metric = 'parties_jouees' order by value desc limit 1")).toEqual({ jour: "2026-12-25", parties: 4600 });
  });

  it("garde des identifiants de forme UUID v7", async () => {
    const r = await drizzle(client).execute<{ n: number }>(sql`select count(*)::int as n from students where substr(id::text, 15, 1) <> '7'`);
    expect(r.rows[0]!.n).toBe(0);
  });
});
