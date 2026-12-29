// Adresses de connexion. Partagé avec les scripts, donc sans `server-only` : aucun secret n'est écrit ici.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type NomAdresse = "DATABASE_URL" | "DATABASE_URL_AUTH" | "DATABASE_URL_DIRECT";

const estLocal = () => process.env.NODE_ENV !== "production" || process.env.BASE_LOCALE === "1";

/** Fichier écrit par `pnpm db:local`, hors Git, lisible par son seul propriétaire. */
export const fichierLocal = () => join(/*turbopackIgnore: true*/ process.cwd(), ".pgdata", "acces.json");

/** La variable d'environnement, sinon la base locale (jamais en production, sauf `BASE_LOCALE=1`). */
export function adresse(nom: NomAdresse): string {
  const valeur = process.env[nom];
  if (valeur) return valeur;
  if (estLocal() && existsSync(fichierLocal())) {
    const lues: unknown = JSON.parse(readFileSync(fichierLocal(), "utf8"));
    if (lues && typeof lues === "object" && nom in lues) {
      const locale = (lues as Record<string, unknown>)[nom];
      if (typeof locale === "string") return locale;
    }
  }
  throw new Error(`${nom} manque. En local, lancez « pnpm db:local ».`);
}

export const hoteLocal = (url: string) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
