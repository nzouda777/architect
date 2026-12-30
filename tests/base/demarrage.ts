import { Client } from "pg";
import type { TestProject } from "vitest/node";
import { grappeJetable } from "../../scripts/grappe-jetable";
import type { Adresses } from "../../scripts/postgres-local";

declare module "vitest" {
  interface ProvidedContext {
    /** Une base migrée et vide. Personne ne s'y connecte : chaque fichier en reçoit une copie. */
    modele: string;
    admin: string;
    adresses: Adresses;
    demo: Adresses;
  }
}

/** Une grappe pour toute l'exécution : un modèle migré, que `adresses.ts` copie pour chaque fichier de tests, et une copie pour la démonstration. */
export default async function demarrer(projet: TestProject) {
  const g = await grappeJetable("architect_essai");
  const c = new Client({ connectionString: g.admin("postgres") });
  await c.connect();
  await c.query("create database architect_demo template architect_essai owner architect_migration");
  await c.end();
  projet.provide("modele", "architect_essai");
  projet.provide("admin", g.admin("postgres"));
  projet.provide("adresses", g.adresses("architect_essai"));
  projet.provide("demo", g.adresses("architect_demo"));
  return g.arreter;
}
