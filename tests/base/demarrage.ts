// Démarre une grappe jetable, la prépare comme en production, applique les vraies migrations depuis une base vide.
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import type { TestProject } from "vitest/node";
import { donnerMotsDePasse, migrer, motDePasse, preparerGrappe, url, type Adresses } from "../../scripts/postgres-local";

declare module "vitest" {
  interface ProvidedContext {
    adresses: Adresses;
    demo: Adresses;
    admin: string;
  }
}

const portLibre = () =>
  new Promise<number>((ok, non) => {
    const s = createServer();
    s.once("error", non);
    s.listen(0, "127.0.0.1", () => {
      const a = s.address();
      s.close(() => (a && typeof a === "object" ? ok(a.port) : non(new Error("Pas de port"))));
    });
  });

export default async function demarrer(projet: TestProject) {
  const dossier = mkdtempSync(join(tmpdir(), "architect-base-"));
  const port = await portLibre();
  const passe = { admin: motDePasse(), migration: motDePasse(), app: motDePasse(), auth: motDePasse() };
  const pg = new EmbeddedPostgres({
    databaseDir: join(dossier, "grappe"),
    port,
    user: "postgres",
    password: passe.admin,
    authMethod: "scram-sha-256",
    persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    // Base jetable : la durabilité ne sert à rien, la vitesse oui.
    postgresFlags: ["-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off", "-c", "unix_socket_directories=", "-c", "listen_addresses=127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  await pg.initialise();
  await pg.start();

  const adresses = (base: string): Adresses => ({
    DATABASE_URL: url("architect_app", passe.app, port, base),
    DATABASE_URL_AUTH: url("architect_auth", passe.auth, port, base),
    DATABASE_URL_DIRECT: url("architect_migration", passe.migration, port, base),
  });
  const essai = adresses("architect_essai");
  await preparerGrappe(url("postgres", passe.admin, port, "postgres"), "architect_essai", passe.migration);
  await migrer(essai.DATABASE_URL_DIRECT);
  await donnerMotsDePasse(essai.DATABASE_URL_DIRECT, [essai.DATABASE_URL, essai.DATABASE_URL_AUTH]);
  // Copie de la base migrée pour les données de démonstration.
  const c = pg.getPgClient("postgres", "127.0.0.1");
  await c.connect();
  await c.query("create database architect_demo template architect_essai owner architect_migration");
  await c.end();

  projet.provide("adresses", essai);
  projet.provide("demo", adresses("architect_demo"));
  projet.provide("admin", url("postgres", passe.admin, port, "architect_essai"));

  return async () => {
    await pg.stop();
    rmSync(dossier, { recursive: true, force: true });
  };
}
