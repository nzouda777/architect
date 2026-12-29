import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { adresse } from "./adresses";
import * as schema from "./schema";

export type Base = NodePgDatabase<typeof schema> & { $client: Pool };
export type Tx = Parameters<Parameters<Base["transaction"]>[0]>[0];

// Un seul pool par processus, même après un rechargement en développement.
const memoire = globalThis as typeof globalThis & { __architect?: { app?: Base; auth?: Base } };
const bases = (memoire.__architect ??= {});

function ouvrir(url: string, max: number): Base {
  const pool = new Pool({ connectionString: url, max, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  // Une connexion perdue au repos ne doit pas arrêter le serveur. Rien de personnel dans ce message.
  pool.on("error", () => console.error("Base : connexion au repos perdue"));
  return drizzle(pool, { schema });
}

/** Interne à `src/server/db/`. Ailleurs : `avecEleve`, `avecAdulte`, `avecEquipe`, `avecSysteme`, `sansIdentite`. */
export const baseApp = (): Base => (bases.app ??= ouvrir(adresse("DATABASE_URL"), 5));

/**
 * Rôle `architect_auth`, pour l'agent acces seulement : adaptateur Better Auth et fonctions `connexion.*`.
 * Il n'a accès ni aux élèves, ni aux classes, ni aux paiements.
 */
export const baseAuth = (): Base => (bases.auth ??= ouvrir(adresse("DATABASE_URL_AUTH"), 3));

export async function fermerBases(): Promise<void> {
  const ouvertes = [bases.app, bases.auth];
  bases.app = bases.auth = undefined;
  await Promise.all(ouvertes.map((b) => b?.$client.end()));
}
