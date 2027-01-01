// pnpm demo:retirer --dev    la même chose dans la base de l'ordinateur
// pnpm demo:retirer    dans Neon, enlève la démonstration et les comptes d'essai, avant l'ouverture au public. Montre tout, puis demande confirmation.
//
// Ce qui part : les lignes semées, les comptes en @exemple.ca et tout ce qui dépend d'eux.
// Ce qui reste : les vrais comptes, les tables de référence (jeux, notions, textes d'accord), les réglages et le journal des vrais gestes.
// Une vraie personne liée à la démonstration : la commande refuse, et ne touche à rien.
import { getTableConfig } from "drizzle-orm/pg-core";
import type { PgTable } from "drizzle-orm/pg-core";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { semer } from "../src/server/db/demo";
import type { BaseDemo } from "../src/server/db/demo/outils";
import { versionModele } from "../src/server/db/socle";
import { choisirBase, direEchec, nommerBase, ouvrirTerminal } from "./terminal";

const q = (nom: string) => `"${nom.replace(/"/g, '""')}"`;
/** Liens « à qui appartient cette ligne » que la base met à vide au lieu d'effacer : sans propriétaire, la ligne inventée resterait. */
const PROPRIETES = new Set([
  "students.created_by", "students.school_id", "classes.created_by", "consent_requests.requested_by", "consent_requests.class_id", "imports.created_by", "library_items.shared_by", "reports.reported_by",
  "tournaments.created_by", "announcements.created_by", "support_tickets.user_id", "messages.sender_id", "data_requests.requested_by", "data_requests.student_id",
  "email_log.user_id", "feedback.author_id", "invitations.invited_by", "quotes.school_id", "stripe_events.invoice_id", "school_followups.created_by", "exports.game_id", "exports.lesson_id", "exports.assignment_id",
  "ai_jobs.game_id", "ai_usage.job_id", "lessons.course_id", "games.course_id", "teams.game_id", "titles.tournament_id", "trusted_networks.added_by",
]);

/** Les lignes que `semer` écrit, sans rien écrire. */
async function lignesSemees(): Promise<Map<string, Record<string, unknown>[]>> {
  const vues = new Map<string, Record<string, unknown>[]>();
  const base = {
    insert: (table: PgTable) => ({
      values: (v: Record<string, unknown> | Record<string, unknown>[]) => {
        const c = getTableConfig(table);
        const cles = c.primaryKeys[0]?.columns ?? c.columns.filter((x) => x.primary);
        const champs = Object.entries(table).filter((x): x is [string, { name: string }] => cles.some((k) => k === x[1]));
        const l = vues.get(c.name) ?? [];
        for (const ligne of Array.isArray(v) ? v : [v]) l.push(Object.fromEntries(champs.map(([champ, col]) => [col.name, ligne[champ] ?? ""])));
        vues.set(c.name, l);
        return Object.assign(Promise.resolve(), { onConflictDoNothing: () => Promise.resolve() });
      },
    }),
    update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
    execute: () => Promise.resolve({ rows: [] }),
  };
  await semer(base as unknown as BaseDemo);
  return vues;
}

export interface Bilan {
  /** Lignes à enlever, par table. */
  lignes: Record<string, number>;
  /** Vraies personnes ou vraies écoles liées à la démonstration. Une seule suffit pour refuser. */
  liens: Record<string, number>;
  /** Écoles inscrites par les comptes d'essai : leur nom est montré avant de confirmer. */
  ecoles: string[];
  /** Écoles avec une licence, mais dont tous les membres sont des comptes d'essai. Elles restent tant que personne ne tranche. */
  ecolesLicence: string[];
  retire: boolean;
}

export async function retirerDemo(direct: string, o: { pourVrai: boolean; /** Le propriétaire a dit que les écoles de `ecolesLicence` sont inventées. */ avecLicence?: boolean }): Promise<Bilan> {
  const semees = await lignesSemees();
  const c = new Client({ connectionString: direct });
  await c.connect();
  try {
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(727003)");
    // Personne n'écrit pendant le compte : ce qui est montré est ce qui part.
    // Un vrai jeu fait avec la version inventée de « Trouver le mot » passe à celle du socle.
    const inventees = (semees.get("game_template_versions") ?? []).map((x) => x.id);
    await c.query("update game_versions set template_version_id = $1 where template_version_id = any ($2::uuid[])", [versionModele("mots"), inventees]);
    await c.query("create temp table a_retirer (tab text not null, cle jsonb not null, primary key (tab, cle)) on commit drop");
    const cles = new Map((await c.query<{ tab: string; cols: string[] }>("select r.relname as tab, array_agg(a.attname::text order by a.attnum) as cols from pg_index i join pg_class r on r.oid = i.indrelid join pg_attribute a on a.attrelid = r.oid and a.attnum = any (i.indkey) where i.indisprimary and r.relnamespace = 'public'::regnamespace group by 1")).rows.map((x) => [x.tab, x.cols]));
    const cle = (tab: string, alias: string) => `jsonb_build_object(${cles.get(tab)!.map((k) => `'${k}', ${alias}.${q(k)}`).join(", ")})`;

    for (const [tab, lignes] of semees) {
      if (!cles.has(tab)) continue;
      await c.query(`insert into a_retirer select $1, ${cle(tab, "x")} from ${q(tab)} x join jsonb_array_elements($2::jsonb) l on ${cles.get(tab)!.map((k) => `x.${q(k)}::text = l ->> '${k}'`).join(" and ")} on conflict do nothing`, [tab, JSON.stringify(lignes)]);
    }
    await c.query("insert into a_retirer select 'users', jsonb_build_object('id', id) from users where email like '%@exemple.ca' on conflict do nothing");

    type Lien = { enfant: string; col: string; parent: string; pcol: string; regle: string };
    const liens = (await c.query<Lien>(`select e.relname as enfant, ea.attname::text as col, p.relname as parent, pa.attname::text as pcol, f.confdeltype::text as regle
      from pg_constraint f join pg_class e on e.oid = f.conrelid join pg_class p on p.oid = f.confrelid
      join pg_attribute ea on ea.attrelid = e.oid and ea.attnum = f.conkey[1] join pg_attribute pa on pa.attrelid = p.oid and pa.attnum = f.confkey[1]
      where f.contype = 'f' and e.relnamespace = 'public'::regnamespace`)).rows.filter((l) => cles.has(l.enfant));
    const suivis = liens.filter((l) => l.regle !== "n" || PROPRIETES.has(`${l.enfant}.${l.col}`));
    const estFaux = (tab: string, col: string) => `exists (select 1 from a_retirer a where a.tab = '${tab}' and a.cle = jsonb_build_object('id', ${col}))`;
    for (let ajout = 1; ajout > 0; ) {
      // Une école inscrite par un compte d'essai : au moins un membre, tous inventés. Avec une licence, seul le propriétaire peut le dire.
      ajout = (await c.query(`insert into a_retirer select 'schools', jsonb_build_object('id', s.id) from schools s
        where exists (select 1 from memberships m where m.school_id = s.id) and not exists (select 1 from memberships m where m.school_id = s.id and not ${estFaux("users", "m.user_id")})
          ${o.avecLicence ? "" : `and not exists (select 1 from licences l where l.school_id = s.id and not ${estFaux("licences", "l.id")})`} on conflict do nothing`)).rowCount ?? 0;
      for (const l of suivis)
        ajout += (await c.query(`insert into a_retirer select '${l.enfant}', ${cle(l.enfant, "e")} from ${q(l.enfant)} e join ${q(l.parent)} p on p.${q(l.pcol)} = e.${q(l.col)} join a_retirer r on r.tab = '${l.parent}' and r.cle = ${cle(l.parent, "p")} on conflict do nothing`)).rowCount ?? 0;
    }

    // Une ligne qui part appartient-elle aussi à quelqu'un qui reste ? Les jeux d'Architect, sans propriétaire, ne sont à personne.
    const reels: Record<string, number> = {};
    for (const l of suivis.filter((x) => ["users", "students", "schools", "classes", "games"].includes(x.parent))) {
      const n = (await c.query<{ n: number }>(`select count(*)::int as n from a_retirer r join ${q(l.enfant)} e on r.tab = '${l.enfant}' and r.cle = ${cle(l.enfant, "e")} join ${q(l.parent)} p on p.${q(l.pcol)} = e.${q(l.col)} where not exists (select 1 from a_retirer x where x.tab = '${l.parent}' and x.cle = ${cle(l.parent, "p")})${l.parent === "games" ? " and p.owner_id is not null" : ""}`)).rows[0]!.n;
      if (n) reels[`${l.enfant}.${l.col}`] = n;
    }
    const lignes = Object.fromEntries((await c.query<{ tab: string; n: number }>("select tab, count(*)::int as n from a_retirer group by 1 order by 2 desc, 1")).rows.map((x) => [x.tab, x.n]));
    const ecolesSemees = (semees.get("schools") ?? []).map((x) => x.id);
    const ecoles = (await c.query<{ name: string }>(`select name from schools s where ${estFaux("schools", "s.id")} and id <> all ($1::uuid[]) order by name`, [ecolesSemees])).rows.map((x) => x.name);
    const ecolesLicence = (await c.query<{ name: string }>(`select name from schools s where not ${estFaux("schools", "s.id")} and exists (select 1 from licences l where l.school_id = s.id)
      and exists (select 1 from memberships m where m.school_id = s.id) and not exists (select 1 from memberships m where m.school_id = s.id and not ${estFaux("users", "m.user_id")}) order by name`)).rows.map((x) => x.name);
    const bilan: Bilan = { lignes, liens: reels, ecoles, ecolesLicence, retire: false };
    if (!o.pourVrai || Object.keys(reels).length || !Object.keys(lignes).length) {
      await c.query("rollback");
      return bilan;
    }

    const fantomes = "select (cle ->> 'id')::uuid from a_retirer where tab in ('users', 'students')";
    await c.query(`delete from auth_events where user_id in (${fantomes}) or student_id in (${fantomes})`);
    // Un lien ou un code d'essai encore valable rouvrirait un compte. Ses notes portent la même empreinte, après les deux-points.
    await c.query("with morts as (select split_part(identifier, ':', 2) as e from verifications where value like '%@exemple.ca%') delete from verifications where value like '%@exemple.ca%' or split_part(identifier, ':', 2) in (select e from morts where e <> '')");
    // Ces totaux ont été calculés avec les élèves inventés. La tâche de nuit recommence à zéro.
    await c.query("delete from metrics_daily");
    // Le journal reste figé pour tout le monde. Seules partent les lignes inventées et les gestes des comptes d'essai, dans cette transaction.
    for (const x of ["audit_log", "consent_versions"]) await c.query(`alter table ${x} disable trigger ${x}_fige`);
    await c.query(`delete from audit_log where actor_id in (${fantomes})`);

    // Les tables se tiennent entre elles : on recommence tant que l'une d'elles se vide.
    let reste = Object.keys(lignes);
    while (reste.length) {
      const encore: string[] = [];
      for (const tab of reste) {
        await c.query("savepoint essai");
        try {
          await c.query(`delete from ${q(tab)} x using a_retirer r where r.tab = '${tab}' and r.cle = ${cle(tab, "x")}`);
          await c.query("release savepoint essai");
        } catch (e) {
          if (!(e && typeof e === "object" && "code" in e && (e.code === "23503" || e.code === "23001"))) throw e;
          await c.query("rollback to savepoint essai");
          encore.push(tab);
        }
      }
      if (encore.length === reste.length) throw new Error("Refusé : des lignes de la démonstration sont retenues par d'autres. Rien n'est enlevé.");
      reste = encore;
    }
    for (const x of ["audit_log", "consent_versions"]) await c.query(`alter table ${x} enable trigger ${x}_fige`);
    // La démonstration avait mis « Trouver le mot » à sa version 3 : la version du socle revient en service.
    await c.query("update game_template_versions v set status = 'en_service' where id = $1 and not exists (select 1 from game_template_versions x where x.template_slug = v.template_slug and x.status = 'en_service')", [versionModele("mots")]);
    await c.query("insert into audit_log (actor_kind, action, reason, target_kind, after) values ('systeme', 'demonstration_retiree', 'Commande lancée par le propriétaire', 'plateforme', $1)", [JSON.stringify({ lignes: Object.values(lignes).reduce((a, b) => a + b, 0) })]);
    if ((await c.query("select 1 from users where email like '%@exemple.ca' limit 1")).rowCount) throw new Error("Refusé : un compte d'essai resterait. Rien n'est enlevé.");
    await c.query("commit");
    return { ...bilan, retire: true };
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    await c.end();
  }
}

async function lancer() {
  const { direct } = choisirBase(process.argv.slice(2));
  const terminal = ouvrirTerminal();
  try {
    console.log(`Base : ${nommerBase(direct)}\nJe compte, sans rien enlever…`);
    let b = await retirerDemo(direct, { pourVrai: false });
    let avecLicence = false;
    if (b.ecolesLicence.length) {
      console.log(`\nCes écoles ont une licence, mais seulement des comptes d'essai :\n${b.ecolesLicence.map((x) => `  ${x}`).join("\n")}`);
      avecLicence = (await terminal.lire("Sont-elles toutes inventées ? Pour les enlever aussi, écrivez INVENTEES : ")).trim() === "INVENTEES";
      if (avecLicence) b = await retirerDemo(direct, { pourVrai: false, avecLicence });
    }
    const total = Object.values(b.lignes).reduce((x, y) => x + y, 0);
    if (!total) return console.log("Cette base ne contient aucune démonstration.");
    if (Object.keys(b.liens).length) {
      console.log("Refusé : de vraies personnes sont liées à la démonstration. Rien n'est enlevé.");
      for (const [lien, n] of Object.entries(b.liens)) console.log(`  ${lien} : ${n}`);
      process.exitCode = 1;
      return;
    }
    console.log(`\n${total} lignes inventées à enlever :`);
    for (const [tab, n] of Object.entries(b.lignes)) console.log(`  ${tab} : ${n}`);
    if (b.ecoles.length) console.log(`\nÉcoles inscrites par des comptes d'essai, enlevées aussi. Vérifiez qu'aucune n'est vraie :\n${b.ecoles.map((x) => `  ${x}`).join("\n")}`);
    console.log("\nLes comptes en @exemple.ca disparaissent, avec leurs classes, élèves, parties et paiements inventés. Les statistiques de l'administration repartent de zéro.\nVos vrais comptes, les jeux, les notions et les réglages restent.\nC'est définitif. Dans Neon, créez d'abord une branche : c'est votre copie de secours.");
    if ((await terminal.lire("\nPour enlever, écrivez RETIRER : ")).trim() !== "RETIRER") return console.log("Rien n'est fait.");
    const fait = await retirerDemo(direct, { pourVrai: true, avecLicence });
    if (fait.retire) return console.log("La démonstration est enlevée.");
    console.log("La base a changé entre-temps. Rien n'est enlevé : relancez la commande.");
    process.exitCode = 1;
  } finally {
    terminal.fermer();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await lancer().catch(direEchec);
