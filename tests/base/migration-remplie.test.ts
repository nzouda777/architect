// Une base en service, arrêtée à la version 0008 et déjà pleine, reçoit les migrations suivantes sans rien perdre.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { afterAll, beforeAll, expect, inject, it } from "vitest";
import { DOSSIER_MIGRATIONS, migrer } from "../../scripts/postgres-local";
import { uuidV7 } from "@/server/db/uuid";

const AVANT = 8;
const base = `rempli_${uuidV7().slice(-12)}`;
const dossier = mkdtempSync(join(tmpdir(), "architect-migrations-"));
let admin: Client;
let c: Client;
let direct: string;
beforeAll(async () => {
  admin = new Client({ connectionString: inject("admin") });
  await admin.connect();
  await admin.query(`create database ${base} owner architect_migration`);
  const u = new URL(process.env.DATABASE_URL_DIRECT!);
  u.pathname = `/${base}`;
  direct = u.href;
  cpSync(DOSSIER_MIGRATIONS, dossier, { recursive: true });
  const f = join(dossier, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(f, "utf8")) as { entries: { idx: number }[] };
  writeFileSync(f, JSON.stringify({ ...journal, entries: journal.entries.filter((e) => e.idx <= AVANT) }));
  c = new Client({ connectionString: direct });
  await c.connect();
  await migrate(drizzle(c), { migrationsFolder: dossier });
});
afterAll(async () => {
  await c?.end();
  await admin.query(`drop database if exists ${base} with (force)`);
  await admin.end();
  rmSync(dossier, { recursive: true, force: true });
});
const une = async (q: string, v: unknown[] = []) => (await c.query<Record<string, unknown>>(q, v)).rows[0];

it("garde les lignes, donne les valeurs de départ, et se rejoue sans effet", async () => {
  expect(await une("select count(*)::int as n from information_schema.columns where column_name in ('class_ranking', 'pst_cents')")).toEqual({ n: 0 });
  const [prof, eleve, classe, jeu, version, tournoi, ligue, inscription, partie, client] = Array.from({ length: 10 }, () => uuidV7());
  const q = (texte: string, v: unknown[]) => c.query(texte, v);
  await q("insert into users (id, name, email, email_verified) values ($1, 'Prof', $2, true)", [prof, `prof-${base}@exemple.ca`]);
  await q("insert into classes (id, name, grade, school_year) values ($1, '4e A', 4, '2026-2027')", [classe]);
  await q("insert into students (id, first_name, last_initial, grade, origin, pseudo) values ($1, 'Ana', 'K.', 4, 'classe', 'Lynx-du-lac')", [eleve]);
  await q("insert into enrollments (class_id, student_id) values ($1, $2)", [classe, eleve]);
  await q("insert into student_settings (student_id, read_aloud) values ($1, true)", [eleve]);
  await q("insert into game_templates (slug, name, island_name, subjects_label, archipelago, position) values ('mots', 'Mots', 'Forêt des mots', 'Français', 1, 1)", []);
  await q("insert into badges (slug, name, position) values ('champion-mots', 'Ancien nom', 4)", []);
  await q("insert into student_badges (student_id, badge_slug) values ($1, 'champion-mots')", [eleve]);
  await q("insert into games (id, template_slug, title, subject, status) values ($1, 'mots', 'Essai', 'francais', 'pret')", [jeu]);
  await q("insert into game_versions (id, game_id, version) values ($1, $2, 1)", [version, jeu]);
  await q("insert into assignments (class_id, title, game_id) values ($1, 'Défi', $2)", [classe, jeu]);
  await q("insert into attempts (id, student_id, game_id, game_version_id, context, status, finished_at, points, max_points, item_count) values ($1, $2, $3, $4, 'maison', 'terminee', now(), 50, 100, 10)", [partie, eleve, jeu, version]);
  await q("insert into tournaments (id, name, game_id, starts_at, ends_at) values ($1, 'Tournoi', $2, now() - interval '1 day', now() + interval '1 day')", [tournoi, jeu]);
  await q("insert into leagues (id, tournament_id, grade) values ($1, $2, 4)", [ligue, tournoi]);
  await q("alter table tournament_entries disable trigger user", []);
  await q("insert into tournament_entries (id, league_id, student_id, pseudo) values ($1, $2, $3, 'Lynx-du-lac')", [inscription, ligue, eleve]);
  await q("alter table tournament_entries enable trigger user", []);
  // Une décision prise à la main sans date, et une demande ouverte.
  await q("insert into appeals (entry_id, reason, status) values ($1, 'Ancienne', 'acceptee'), ($1, 'Ouverte', 'ouverte')", [inscription]);
  await q("insert into billing_customers (id, user_id, billing_email, province) values ($1, $2, 'prof@exemple.ca', 'BC')", [client, prof]);
  await q("insert into invoices (number, customer_id, description, subtotal_cents, credit_cents, gst_cents, qst_cents, total_cents, province) values ('ARC-1', $1, 'Famille', 1000, 100, 45, 63, 1008, 'BC'), ('ARC-2', $1, 'Famille', 1000, 0, 50, 100, 1150, 'QC')", [client]);
  const avant = await une("select (select count(*) from attempts) as a, (select count(*) from brick_ledger) as b, (select count(*) from invoices) as i, (select count(*) from appeals) as x");

  await migrer(direct);
  await migrer(direct);

  expect(await une("select (select count(*) from attempts) as a, (select count(*) from brick_ledger) as b, (select count(*) from invoices) as i, (select count(*) from appeals) as x")).toEqual(avant);
  expect(await une("select read_aloud, class_ranking from student_settings")).toEqual({ read_aloud: true, class_ranking: false });
  expect(await une("select ranking_closed from classes")).toEqual({ ranking_closed: false });
  expect(await une("select clue_shared, points from attempts")).toEqual({ clue_shared: false, points: 50 });
  expect(await une("select difficulty from assignments")).toEqual({ difficulty: "meme" });
  expect((await c.query("select number, credit_cents, discount_cents, qst_cents, pst_cents, total_cents from invoices order by number")).rows).toEqual([
    { number: "ARC-1", credit_cents: 100, discount_cents: null, qst_cents: 63, pst_cents: 63, total_cents: 1008 }, { number: "ARC-2", credit_cents: 0, discount_cents: null, qst_cents: 100, pst_cents: 0, total_cents: 1150 },
  ]);
  expect((await c.query("select status, decided_at is not null as datee from appeals order by reason")).rows).toEqual([{ status: "acceptee", datee: true }, { status: "ouverte", datee: false }]);
  // L'élève retrouve son badge d'avant, et le garde.
  await c.query("begin");
  await c.query("set local role architect_interne");
  await c.query("select set_config('app.acteur', 'eleve', true), set_config('app.identite', $1, true)", [eleve]);
  expect(await une("select gagne_le is not null as gagne, nouveau, fait, sur from app.mes_badges() where badge = 'champion-mots'")).toEqual({ gagne: true, nouveau: false, fait: 10, sur: 10 });
  await c.query("rollback");
  // L'ancienne version de l'application écrit encore une facture sans connaître les nouvelles colonnes.
  await q("insert into invoices (number, customer_id, description, subtotal_cents, total_cents, province) values ('ARC-3', $1, 'Famille', 700, 700, 'AB')", [client]);
});
