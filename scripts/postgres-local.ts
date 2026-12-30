// Outils communs à la base locale, aux migrations et aux tests.
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";
import { Client, escapeIdentifier, escapeLiteral } from "pg";
import type { NomAdresse } from "../src/server/db/adresses";
import * as schema from "../src/server/db/schema";
import { semerSocle } from "../src/server/db/socle";

export type Adresses = Record<NomAdresse, string>;
export const motDePasse = () => randomBytes(24).toString("base64url");
export const DOSSIER_MIGRATIONS = fileURLToPath(new URL("../src/server/db/migrations", import.meta.url));

/** Binaires du paquet embedded-postgres pour cette machine. */
export async function binaires(): Promise<{ initdb: string; pg_ctl: string; postgres: string }> {
  const plateforme = process.platform === "win32" ? "windows" : process.platform;
  const depuis = createRequire(createRequire(import.meta.url).resolve("embedded-postgres"));
  return (await import(depuis.resolve(`@embedded-postgres/${plateforme}-${process.arch}`))) as { initdb: string; pg_ctl: string; postgres: string };
}

export const url = (role: string, passe: string, port: number, base: string) => `postgres://${role}:${passe}@127.0.0.1:${port}/${base}`;

/**
 * Prépare une grappe neuve comme chez Neon : un rôle de migration qui n'est pas superutilisateur, propriétaire de la base.
 * Comme `neondb_owner`, il contourne la RLS ; l'application, jamais.
 */
export async function preparerGrappe(admin: string, base: string, passe: string): Promise<void> {
  const c = new Client({ connectionString: admin });
  await c.connect();
  try {
    await c.query(`create role architect_migration login createrole bypassrls password ${escapeLiteral(passe)}`);
    await c.query(`create database ${escapeIdentifier(base)} owner architect_migration`);
  } finally {
    await c.end();
  }
}

/** Applique les migrations manquantes, puis ajoute au socle ce qui manque. Un verrou empêche deux migrations en même temps. */
export async function migrer(direct: string): Promise<void> {
  const c = new Client({ connectionString: direct });
  await c.connect();
  try {
    await c.query("select pg_advisory_lock(727001)");
    await migrate(drizzle(c), { migrationsFolder: DOSSIER_MIGRATIONS });
    await drizzle(c, { schema }).transaction((tx) => semerSocle(tx));
  } finally {
    await c.end();
  }
}

/** Donne aux rôles de connexion le mot de passe écrit dans leur adresse. */
export async function donnerMotsDePasse(direct: string, adresses: string[]): Promise<void> {
  const c = new Client({ connectionString: direct });
  await c.connect();
  try {
    for (const a of adresses) {
      const { username, password } = new URL(a);
      if (!["architect_app", "architect_auth"].includes(username)) throw new Error(`Rôle inattendu dans une adresse : ${username}`);
      if (password.length < 16) throw new Error(`Mot de passe trop court pour ${username}`);
      await c.query(`alter role ${escapeIdentifier(username)} password ${escapeLiteral(decodeURIComponent(password))}`);
    }
  } finally {
    await c.end();
  }
}
