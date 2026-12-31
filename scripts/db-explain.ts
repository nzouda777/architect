// pnpm db:explain    10 000 élèves inventés, puis les requêtes des listes et des rapports, jouées par architect_app avec la RLS.
// Échoue si une requête dépasse le budget ou parcourt une grande table en entier pour presque rien.
import { sql, type SQL } from "drizzle-orm";
import { Client } from "pg";
import { grappeJetable } from "./grappe-jetable";

const BUDGET_MS = 100;
const GRANDE = 5_000;
const BUDGET_TACHE_S = 30;

// Une école de 1 000 élèves (40 classes) et 18 de 500. 400 classes de 25, un enseignant par classe, 5 000 parents de deux enfants.
const REMPLIR = `
create function pg_temp.i(g text, n bigint) returns uuid language sql immutable as $$
  select (substr(h, 1, 12) || '7' || substr(h, 14, 3) || '8' || substr(h, 18, 15))::uuid from (select md5(g || ':' || n) as h) x $$;
insert into schools (id, name, province, status) select pg_temp.i('ecole', n), 'École ' || n, 'QC', 'active' from generate_series(0, 18) n;
insert into users (id, name, email, email_verified) select pg_temp.i('prof', n), 'Prof ' || n, 'prof' || n || '@exemple.ca', true from generate_series(0, 399) n;
insert into users (id, name, email, email_verified) select pg_temp.i('parent', n), 'Parent ' || n, 'parent' || n || '@exemple.ca', true from generate_series(0, 4999) n;
insert into users (id, name, email, email_verified) select pg_temp.i('autre', n), 'Autre ' || n, 'autre' || n || '@exemple.ca', true from generate_series(0, 1) n;
insert into staff_roles (user_id, role) values (pg_temp.i('autre', 1), 'administration');
create temp table k as select n, pg_temp.i('classe', n) as id, case when n < 40 then 0 else 1 + (n - 40) / 20 end as ecole from generate_series(0, 399) n;
insert into memberships (user_id, school_id, role) select pg_temp.i('prof', n), pg_temp.i('ecole', ecole), 'enseignant' from k;
insert into memberships (user_id, school_id, role) values (pg_temp.i('autre', 0), pg_temp.i('ecole', 0), 'direction');
insert into classes (id, school_id, name, grade, school_year) select id, pg_temp.i('ecole', ecole), 'Classe ' || n, 1 + n % 6, '2026-2027' from k;
insert into class_teachers (class_id, user_id) select id, pg_temp.i('prof', n) from k;
create temp table s as select n, pg_temp.i('eleve', n) as id, n / 25 as classe from generate_series(0, 9999) n;
insert into students (id, first_name, last_initial, grade, school_id, origin, pseudo)
  select s.id, (array['Ana','Ben','Cléo','Dan','Éva','Finn','Gina'])[1 + s.n % 7], 'K.', 1 + k.n % 6, pg_temp.i('ecole', k.ecole), 'import', 'Pseudo-' || s.n from s join k on k.n = s.classe;
insert into enrollments (class_id, student_id) select pg_temp.i('classe', classe), id from s;
insert into guardianships (user_id, student_id) select pg_temp.i('parent', n / 2), id from s;
insert into consents (student_id, version_id, scope, granted, signer_name, signed_at) select id, (select id from consent_versions order by version desc limit 1), p, true, 'Parent', now() - interval '60 days' from s, unnest(array['compte','tournois','partage']) p;
insert into student_settings (student_id, class_ranking) select id, true from s;
insert into skills (slug, name, subject, position) select 'notion' || n, 'Notion ' || n, 'francais', n from generate_series(1, 7) n;
insert into games (id, owner_id, template_slug, title, subject, grade, skill_slug, status) select pg_temp.i('jeu', n), pg_temp.i('prof', n % 400), 'quiz', 'Jeu ' || n || case when n % 50 = 0 then ' de la forêt' else ' des nombres' end, 'francais', 4, 'notion' || (1 + n % 7), 'pret' from generate_series(0, 7999) n;
insert into game_versions (id, game_id, version) select pg_temp.i('gv', n), pg_temp.i('jeu', n), 1 from generate_series(0, 7999) n;
insert into library_items (game_id, author_label, subject_label, status, submitted_at, published_at)
  select pg_temp.i('jeu', n), 'Prof', 'Français', case when n % 100 = 0 then 'en_attente' else 'publie' end, now() - n * interval '1 minute', case when n % 100 <> 0 then now() end from generate_series(0, 3999) n;
insert into assignments (id, class_id, created_by, title, game_id, status, opens_at, due_at)
  select pg_temp.i('defi', c * 10 + d), pg_temp.i('classe', c), pg_temp.i('prof', c), 'Défi ' || d, pg_temp.i('jeu', c), case when d < 3 then 'ouvert' else 'termine' end, now() - d * interval '7 days', now() + (3 - d) * interval '7 days' from generate_series(0, 399) c, generate_series(0, 9) d;
insert into assignment_targets (assignment_id, class_id, student_id, completed_at) select pg_temp.i('defi', classe * 10 + d), pg_temp.i('classe', classe), id, case when (n + d) % 4 > 0 then now() end from s, generate_series(0, 9) d;
insert into tournaments (id, name, game_id, status, starts_at, ends_at) values (pg_temp.i('tournoi', 1), 'Tournoi', pg_temp.i('jeu', 0), 'ouvert', now() - interval '20 days', now() + interval '10 days');
insert into leagues (id, tournament_id, grade) select pg_temp.i('ligue', g), pg_temp.i('tournoi', 1), g from generate_series(1, 6) g;
insert into tournament_entries (league_id, student_id, pseudo) select pg_temp.i('ligue', 1 + classe % 6), id, 'Pseudo-' || n from s;
insert into attempts (id, student_id, game_id, game_version_id, context, class_id, assignment_id, tournament_id, status, started_at, finished_at, points, max_points, first_try_correct, item_count, duration_seconds)
  select pg_temp.i('partie', n * 40 + a), id, pg_temp.i('jeu', classe), pg_temp.i('gv', classe), case when a < 20 then 'classe' when a < 32 then 'maison' else 'tournoi' end,
    case when a < 20 then pg_temp.i('classe', classe) end, case when a < 10 then pg_temp.i('defi', classe * 10 + a) end, case when a >= 32 then pg_temp.i('tournoi', 1) end,
    'terminee', now() - (a % 14) * interval '1 day', now() - (a % 14) * interval '1 day', 5 * ((n * 7 + a * 13) % 20), 100, (n + a) % 11, 10, 200 from s, generate_series(0, 39) a;
insert into brick_ledger (student_id, delta, reason, attempt_id, created_at) select student_id, points / 5, 'partie', id, finished_at from attempts where points >= 5;
insert into attempt_events (attempt_id, seq, kind, answer, correct, first_try, points) select pg_temp.i('partie', n * 40), q, 'reponse', '"Oui"', (n + q) % 3 > 0, true, 10 from s, generate_series(1, 10) q;
insert into skill_progress (student_id, skill_slug, class_id, percent) select id, 'notion' || p, pg_temp.i('classe', classe), 30 + (n * 7 + p * 11) % 70 from s, generate_series(1, 7) p;
insert into skill_history (student_id, class_id, week_start, percent) select id, pg_temp.i('classe', classe), date '2026-11-16' + 7 * w, 50 + (n + w) % 40 from s, generate_series(0, 5) w;
insert into play_time (student_id, day, class_id, activity, minutes) select id, current_date - j, case when j % 2 = 0 then pg_temp.i('classe', classe) end, 'jeu', 10 + n % 20 from s, generate_series(0, 27) j;
insert into brick_ledger (student_id, delta, reason) select id, 5, 'depart' from s, generate_series(1, 20) j;
insert into notifications (student_id, kind, title, created_at) select id, 'defi', 'Un nouveau défi', now() - j * interval '1 day' from s, generate_series(1, 10) j;
insert into threads (id, class_id, teacher_id, parent_id, student_id, last_message_at) select pg_temp.i('fil', n), pg_temp.i('classe', classe), pg_temp.i('prof', classe), pg_temp.i('parent', n / 2), id, now() from s;
insert into messages (thread_id, sender_id, body) select pg_temp.i('fil', n), pg_temp.i('parent', n / 2), 'Bonjour' from s, generate_series(1, 5) j;
insert into auth_events (created_at, space, outcome, reason, network_hmac) select now() - n * interval '1 minute', 'eleve', case when n % 40 = 0 then 'echec' else 'reussi' end, case when n % 40 = 0 then 'image_fausse' else 'reussi' end, 'r' || n % 500 from generate_series(1, 100000) n;
insert into audit_log (created_at, actor_kind, action) select now() - n * interval '1 minute', 'systeme', 'essai' from generate_series(1, 50000) n;
insert into billing_customers (id, user_id, billing_email, province) select pg_temp.i('client', n), pg_temp.i('parent', n), 'parent' || n || '@exemple.ca', 'QC' from generate_series(0, 4999) n;
insert into invoices (number, customer_id, description, subtotal_cents, gst_cents, qst_cents, total_cents, province, status, issued_at, paid_at)
  select 'E-' || n, pg_temp.i('client', n % 5000), 'Famille', 699, 35, 70, 804, 'QC', 'payee', now() - n * interval '1 hour', now() from generate_series(0, 19999) n;
`;

interface Noeud {
  "Node Type": string;
  "Relation Name"?: string;
  "Actual Rows": number;
  "Actual Loops": number;
  "Rows Removed by Filter"?: number;
  Plans?: Noeud[];
}
const noeuds = (n: Noeud): Noeud[] => [n, ...(n.Plans ?? []).flatMap(noeuds)];

const g = await grappeJetable("architect_volume");
let echecs = 0;
const admin = new Client({ connectionString: g.admin("architect_volume") });
let fermer = async () => {};
try {
  Object.assign(process.env, g.adresses("architect_volume"));
  await admin.connect();
  // Les déclencheurs sont coupés pour remplir vite. Ils sont vérifiés par les tests.
  await admin.query("set session_replication_role = replica");
  await admin.query(REMPLIR);
  await admin.query("set session_replication_role = origin");
  await admin.query("vacuum analyze");
  const id = async (genre: string, n: number) =>
    (await admin.query<{ id: string }>(`select (substr(h, 1, 12) || '7' || substr(h, 14, 3) || '8' || substr(h, 18, 15))::uuid as id from (select md5($1) as h) x`, [`${genre}:${n}`])).rows[0]!.id;
  const { avecAdulte, avecEleve, avecEquipe, fermerBases } = await import("../src/server/db");
  fermer = fermerBases;
  const [prof, parent, direction, equipe] = [await id("prof", 3), await id("parent", 40), await id("autre", 0), await id("autre", 1)];
  const jeu = await id("jeu", 3);
  const [eleve, classe, defi, ecole, ligue, fil] = [await id("eleve", 80), await id("classe", 3), await id("defi", 30), await id("ecole", 0), await id("ligue", 4), await id("fil", 80)];

  type Tx = Parameters<Parameters<typeof avecEleve>[1]>[0];
  type Porte = <T>(f: (tx: Tx) => Promise<T>) => Promise<T>;
  const enseignant: Porte = (f) => avecAdulte({ userId: prof, espace: "enseignant" }, f);
  const famille: Porte = (f) => avecAdulte({ userId: parent, espace: "famille" }, f);
  const ecoleP: Porte = (f) => avecAdulte({ userId: direction, espace: "ecole" }, f);
  const admini: Porte = (f) => avecEquipe({ userId: equipe }, f);
  const enfant: Porte = (f) => avecEleve(eleve, f);

  const REQUETES: [string, Porte, SQL][] = [
    ["PrfEleves : élèves de la classe", enseignant, sql`select s.id, s.first_name, s.last_initial, s.last_active_at from students s join enrollments e on e.student_id = s.id where e.class_id = ${classe} and e.left_at is null order by s.first_name`],
    ["PrfAccueil : toutes mes classes et leurs effectifs", enseignant, sql`select c.id, c.name, count(e.id) from classes c left join enrollments e on e.class_id = c.id and e.left_at is null where c.id in (select ct.class_id from class_teachers ct where ct.user_id = ${prof}) group by c.id, c.name`],
    ["PrfDefis : défis et nombre de finis", enseignant, sql`select a.id, a.title, a.due_at, count(x.id), count(x.completed_at) from assignments a join assignment_targets x on x.assignment_id = a.id where a.class_id = ${classe} and a.status = 'ouvert' and a.deleted_at is null group by a.id order by a.due_at`],
    ["PrfResultats : questions ratées", enseignant, sql`select g.seq, count(*), count(*) filter (where g.correct) from attempts a join attempt_events g on g.attempt_id = a.id where a.assignment_id = ${defi} and g.first_try group by g.seq order by 1`],
    ["Suivi : notions de la classe", enseignant, sql`select p.student_id, p.skill_slug, p.percent from skill_progress p where p.class_id = ${classe}`],
    ["Suivi : six semaines", enseignant, sql`select h.student_id, h.week_start, h.percent from skill_history h where h.class_id = ${classe} order by h.week_start`],
    ["Suivi : temps de la semaine", enseignant, sql`select t.student_id, sum(t.minutes) from play_time t where t.class_id = ${classe} and t.day > current_date - 7 group by 1`],
    ["PrfFiche : derniers jeux", enseignant, sql`select a.id, a.points, a.finished_at from attempts a where a.student_id = ${eleve} and a.status = 'terminee' order by a.finished_at desc limit 10`],
    ["PrfMessages : mes fils", enseignant, sql`select t.id, t.last_message_at from threads t where t.teacher_id = ${prof} order by t.last_message_at desc limit 30`],
    ["PrfMessages : un fil", enseignant, sql`select m.body, m.created_at from messages m where m.thread_id = ${fil} order by m.created_at`],
    ["PrfBiblio : jeux publiés", enseignant, sql`select l.id, g.title from library_items l join games g on g.id = l.game_id where l.status = 'publie' order by l.published_at desc limit 24`],
    ["PrfRecherche : jeu par mot, sans accent", enseignant, sql`select g.id, g.title from games g where g.search_text like '%' || app.sans_accents('Forêt') || '%' limit 20`],
    ["FamAccueil : parties de mon enfant", famille, sql`select a.id, a.points from attempts a where a.student_id = ${eleve} and a.finished_at > now() - interval '7 days' order by a.finished_at desc`],
    ["FamAccueil : temps des sept jours", famille, sql`select t.day, sum(t.minutes) from play_time t where t.student_id = ${eleve} and t.day > current_date - 7 group by 1 order by 1`],
    ["FamCompte : mes reçus", famille, sql`select i.number, i.total_cents from invoices i where i.customer_id in (select b.id from billing_customers b where b.user_id = ${parent}) order by i.issued_at desc limit 20`],
    ["ElvClasses : mes défis", enfant, sql`select a.id, a.title, a.due_at from assignments a join assignment_targets x on x.assignment_id = a.id where x.student_id = ${eleve} and x.completed_at is null and a.status = 'ouvert' order by a.due_at`],
    ["ElvMaison : mes briques", enfant, sql`select sum(b.delta) from brick_ledger b where b.student_id = ${eleve}`],
    ["ElvMessages : mes nouvelles", enfant, sql`select n.title from notifications n where n.student_id = ${eleve} order by n.created_at desc limit 20`],
    ["ElvTournoi : classement de la ligue", enfant, sql`select * from app.classement(${ligue}::uuid, now() - interval '7 days', now())`],
    ["ElvProfil : mes badges, donnés et comptés", enfant, sql`select * from app.mes_badges()`],
    ["Classement de classe de la semaine", enfant, sql`select * from app.classement_classe(${classe}::uuid)`],
    ["Finale : finalistes présents", enfant, sql`select * from app.finale_presence(${ligue}::uuid)`],
    ["JeuIntro : un jeu, sa version et ses questions", enfant, sql`select g.title, v.id, i.prompt from games g join game_versions v on v.game_id = g.id left join game_items i on i.game_version_id = v.id where g.id = ${jeu}`],
    ["EcoAccueil : chiffres de l'école (1 000 élèves)", ecoleP, sql`select * from app.ecole_synthese(${ecole}::uuid, current_date - 7)`],
    ["EcoClasses : classes et accords", ecoleP, sql`select * from app.ecole_classes(${ecole}::uuid)`],
    ["EcoRapport : notions par niveau", ecoleP, sql`select * from app.ecole_rapport(${ecole}::uuid)`],
    ["AdminUsers : recherche d'un adulte", admini, sql`select u.id, u.name from users u where u.email = 'parent77@exemple.ca'`],
    ["AdminUsers : derniers comptes", admini, sql`select u.id, u.name from users u order by u.created_at desc limit 50`],
    ["AdmSecurite : dernières tentatives", admini, sql`select a.created_at, a.reason from auth_events a where a.outcome <> 'reussi' order by a.created_at desc limit 50`],
    ["AdmSecurite : compte des 24 heures", admini, sql`select a.outcome, count(*) from auth_events a where a.created_at > now() - interval '24 hours' group by 1`],
    ["AdminJournal : dernières actions", admini, sql`select j.action from audit_log j order by j.created_at desc limit 50`],
    ["AdminPaiements : dernières factures", admini, sql`select i.number, i.total_cents from invoices i order by i.issued_at desc limit 50`],
    ["AdmRelecture : à relire", admini, sql`select l.id from library_items l where l.status = 'en_attente' order by l.submitted_at limit 50`],
  ];

  console.log(`${"Requête".padEnd(52)} ${"ms".padStart(7)} ${"lignes".padStart(7)}  parcours complets`);
  for (const [nom, porte, requete] of REQUETES) {
    // Deux passages : on garde le second, cache chaud, comme en service.
    let plan: { Plan: Noeud; "Execution Time": number } | undefined;
    for (let i = 0; i < 2; i++) {
      const r = await porte((tx) => tx.execute<{ "QUERY PLAN": { Plan: Noeud; "Execution Time": number }[] }>(sql`explain (analyze, format json) ${requete}`));
      plan = r.rows[0]!["QUERY PLAN"][0]!;
    }
    const tous = noeuds(plan!.Plan);
    const complets = tous.filter((n) => n["Node Type"] === "Seq Scan" && (n["Rows Removed by Filter"] ?? 0) + n["Actual Rows"] > GRANDE).map((n) => n["Relation Name"]);
    const ms = plan!["Execution Time"];
    const mauvais = ms > BUDGET_MS || complets.length > 0;
    if (mauvais) echecs++;
    console.log(`${nom.padEnd(52)} ${ms.toFixed(1).padStart(7)} ${String(Math.round(plan!.Plan["Actual Rows"])).padStart(7)}  ${complets.join(", ") || "-"}${mauvais ? "   A CORRIGER" : ""}`);
    if (mauvais && process.argv.includes("--plan")) console.log(JSON.stringify(plan!.Plan, ["Node Type", "Relation Name", "Index Name", "Filter", "Index Cond", "Actual Rows", "Actual Loops", "Actual Total Time", "Rows Removed by Filter", "Plans"], 1));
  }

  // Les tâches planifiées, sur les mêmes 10 000 élèves. Une route s'arrête à 60 secondes. Personne ne reçoit de courriel : chaque parent a coupé le bilan.
  await admin.query("insert into user_settings (user_id, email_preferences) select id, '{\"bilan\": false}' from users on conflict (user_id) do update set email_preferences = excluded.email_preferences");
  const [{ analyser }, { faireBilans }, { effacer }, { suivreLigues }, { mesurerJour }, { decalerJour, instantLocal, lundiDe }] = await Promise.all([
    import("../src/server/taches/analyses"), import("../src/server/taches/bilans"), import("../src/server/taches/effacement"), import("../src/server/taches/ligues"), import("../src/server/taches/mesures"), import("../src/server/temps-de-jeu"),
  ]);
  const ici = new Date();
  const TACHES: [string, () => Promise<object>][] = [
    ["mesures", () => mesurerJour(ici)],
    ["analyses", () => analyser(ici)],
    // Le dimanche de la semaine passée : la semaine pleine la plus récente.
    ["bilans", () => faireBilans(instantLocal(decalerJour(lundiDe(ici), -1), 19 * 60))],
    ["ligues", () => suivreLigues(ici)],
    ["effacement", () => effacer()],
  ];
  console.log(`\n${"Tâche".padEnd(14)} ${"s".padStart(6)}`);
  for (const [nom, faire] of TACHES) {
    const debut = performance.now();
    const r = await faire();
    const s = (performance.now() - debut) / 1000;
    if (s > BUDGET_TACHE_S) echecs++;
    console.log(`${nom.padEnd(14)} ${s.toFixed(1).padStart(6)}  ${JSON.stringify(r)}${s > BUDGET_TACHE_S ? "   A CORRIGER" : ""}`);
  }
} finally {
  await fermer();
  await admin.end();
  await g.arreter();
}
console.log(echecs ? `${echecs} requête(s) à corriger.` : `Toutes les requêtes passent sous ${BUDGET_MS} ms, sans parcours complet d'une grande table.`);
process.exitCode = echecs ? 1 : 0;
