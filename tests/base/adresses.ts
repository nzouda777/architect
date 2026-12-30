import { randomBytes } from "node:crypto";
import { Client } from "pg";
import { afterAll, inject } from "vitest";
import { fermerBases } from "@/server/db";

// Les tests passent par le vrai code, donc par architect_app et architect_auth. DATABASE_URL_DIRECT sert à préparer les données.
// Chaque fichier a sa propre base : deux fichiers en même temps ne se voient pas, et un test peut compter toute la plateforme.
const nom = `essai_${randomBytes(6).toString("hex")}`;
const admin = async (requete: string) => {
  const c = new Client({ connectionString: inject("admin") });
  await c.connect();
  try {
    await c.query(requete);
  } finally {
    await c.end();
  }
};
await admin(`create database ${nom} template ${inject("modele")} owner architect_migration`);
for (const [cle, adresse] of Object.entries(inject("adresses"))) {
  const u = new URL(adresse);
  u.pathname = `/${nom}`;
  process.env[cle] = u.href;
}
afterAll(async () => {
  await fermerBases();
  await admin(`drop database if exists ${nom} with (force)`);
});
