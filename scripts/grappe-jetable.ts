// Une grappe Postgres jetable, préparée comme en production puis migrée depuis une base vide. Sert aux tests et aux mesures.
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { donnerMotsDePasse, migrer, motDePasse, preparerGrappe, url, type Adresses } from "./postgres-local";

const portLibre = () =>
  new Promise<number>((ok, non) => {
    const s = createServer();
    s.once("error", non);
    s.listen(0, "127.0.0.1", () => {
      const a = s.address();
      s.close(() => (a && typeof a === "object" ? ok(a.port) : non(new Error("Pas de port"))));
    });
  });

export async function grappeJetable(base: string) {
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
  const adresses = (nom: string): Adresses => ({
    DATABASE_URL: url("architect_app", passe.app, port, nom),
    DATABASE_URL_AUTH: url("architect_auth", passe.auth, port, nom),
    DATABASE_URL_DIRECT: url("architect_migration", passe.migration, port, nom),
  });
  const arreter = async () => {
    await pg.stop();
    rmSync(dossier, { recursive: true, force: true });
  };
  try {
    await pg.initialise();
    await pg.start();
    await preparerGrappe(url("postgres", passe.admin, port, "postgres"), base, passe.migration);
    const a = adresses(base);
    await migrer(a.DATABASE_URL_DIRECT);
    await donnerMotsDePasse(a.DATABASE_URL_DIRECT, [a.DATABASE_URL, a.DATABASE_URL_AUTH]);
  } catch (erreur) {
    await arreter().catch(() => {});
    throw erreur;
  }
  return { adresses, admin: (nom: string) => url("postgres", passe.admin, port, nom), arreter };
}
