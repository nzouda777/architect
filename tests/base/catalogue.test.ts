import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { proprietaire, type Proprietaire } from "./monde";

// Parcourt le catalogue de Postgres : une nouvelle table mal protégée fait échouer ce fichier sans qu'on y touche.
let p: Proprietaire;
beforeAll(async () => void (p = await proprietaire()));
afterAll(() => p.fermer());
const lignes = async (requete: string) => (await p.client.query<Record<string, string>>(requete)).rows;

/** Seules tables lisibles sans identité. Aucune ne parle d'une personne. */
const OUVERTES = ["announcements", "badges", "consent_versions", "game_template_versions", "game_templates", "house_catalog", "service_checks", "service_incidents", "skills", "team_phrases"];

describe("catalogue", () => {
  it("force la RLS sur toutes les tables", async () => {
    expect(await lignes(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not (relrowsecurity and relforcerowsecurity)`)).toEqual([]);
    expect((await lignes(`select count(*) as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`))[0]!.n).not.toBe("0");
  });

  it("indexe chaque clé étrangère", async () => {
    // Les colonnes de la clé doivent être les premières d'un index complet, ou d'un index partiel « is not null ».
    expect(
      await lignes(`
        select c.conrelid::regclass::text as table, c.conname as cle from pg_constraint c
        where c.contype = 'f' and c.connamespace = 'public'::regnamespace and not exists (
          select 1 from pg_index i where i.indrelid = c.conrelid
            and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) ~ '^\\([a-z_]+ IS NOT NULL\\)$')
            and (select array_agg(k order by k) from unnest((i.indkey::int2[])[0:cardinality(c.conkey) - 1]) k) = (select array_agg(k order by k) from unnest(c.conkey) k))`),
    ).toEqual([]);
  });

  it("n'ouvre sans condition que les tables de référence", async () => {
    const r = await lignes(`select distinct tablename from pg_policies where schemaname = 'public' and 'architect_app' = any(roles) and qual = 'true'`);
    const permises = OUVERTES.filter((n) => n !== "announcements");
    expect(r.map((l) => l.tablename).filter((n) => !permises.includes(n!))).toEqual([]);
  });

  it("donne à chaque règle un rôle précis, jamais PUBLIC", async () => {
    expect(await lignes(`select tablename, policyname from pg_policies where schemaname = 'public' and 'public' = any(roles)`)).toEqual([]);
  });

  it("garde des rôles sans pouvoir : ni propriétaires de tables, ni BYPASSRLS, ni superutilisateurs", async () => {
    expect(await lignes(`select rolname from pg_roles where rolname in ('architect_app','architect_auth','architect_interne') and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolinherit)`)).toEqual([]);
    expect(await lignes(`select c.relname from pg_class c join pg_roles r on r.oid = c.relowner where c.relnamespace = 'public'::regnamespace and r.rolname in ('architect_app','architect_auth','architect_interne')`)).toEqual([]);
    expect(await lignes(`select 1 from pg_auth_members m join pg_roles r on r.oid = m.member where r.rolname in ('architect_app','architect_auth')`)).toEqual([]);
  });

  it("fixe le chemin de recherche de chaque fonction à privilèges, et ne l'ouvre pas à tous", async () => {
    const f = `from pg_proc p join pg_roles r on r.oid = p.proowner where p.pronamespace in ('app'::regnamespace, 'connexion'::regnamespace)`;
    expect(await lignes(`select p.proname ${f} and p.prosecdef and (r.rolname <> 'architect_interne' or not coalesce(p.proconfig::text, '') like '%search_path%')`)).toEqual([]);
    expect(await lignes(`select p.proname ${f} and has_function_privilege('public', p.oid, 'execute')`)).toEqual([]);
    expect(await lignes(`select p.proname ${f} and p.pronamespace = 'connexion'::regnamespace and has_function_privilege('architect_app', p.oid, 'execute')`)).toEqual([]);
  });

  it("ferme à l'application les secrets de connexion et les écritures de journaux", async () => {
    for (const table of ["accounts", "verifications", "two_factor", "auth_rate_limits", "rate_limits"])
      expect(await lignes(`select 1 where has_any_column_privilege('architect_app', '${table}', 'select,insert,update')`), table).toEqual([]);
    for (const table of ["audit_log", "auth_events", "consents", "consent_versions"])
      expect(await lignes(`select 1 where has_any_column_privilege('architect_app', '${table}', 'update') or has_table_privilege('architect_app', '${table}', 'delete')`), table).toEqual([]);
    for (const [table, colonne] of [["sessions", "token"], ["student_sessions", "token_hash"], ["student_credentials", "image_hash"], ["student_credentials", "card_hash"]])
      expect(await lignes(`select 1 where has_column_privilege('architect_app', '${table}', '${colonne}', 'select')`), colonne).toEqual([]);
    for (const table of ["students", "consents", "attempts", "messages", "invoices", "classes"])
      expect(await lignes(`select 1 where has_any_column_privilege('architect_auth', '${table}', 'select,insert,update')`), table).toEqual([]);
  });

  it("garde l'argent en entiers et les moments avec fuseau", async () => {
    expect(await lignes(`select table_name, column_name from information_schema.columns where table_schema = 'public' and (data_type = 'timestamp without time zone' or (column_name like '%cents' and data_type <> 'integer'))`)).toEqual([]);
  });
});
