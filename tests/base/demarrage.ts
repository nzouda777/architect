import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { grappeJetable } from "../../scripts/grappe-jetable";
import type { Adresses } from "../../scripts/postgres-local";

declare module "vitest" {
  interface ProvidedContext {
    adresses: Adresses;
    demo: Adresses;
  }
}

/** Une grappe pour toute l'exécution : une base pour les essais, une copie pour la démonstration. */
export default async function demarrer(projet: TestProject) {
  const g = await grappeJetable("architect_essai");
  const c = new Client({ connectionString: g.admin("postgres") });
  await c.connect();
  await c.query("create database architect_demo template architect_essai owner architect_migration");
  await c.end();
  projet.provide("adresses", g.adresses("architect_essai"));
  projet.provide("demo", g.adresses("architect_demo"));
  return g.arreter;
}
