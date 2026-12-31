import "server-only";
import { Client } from "pg";
import { adresse } from "./adresses";

// Pourquoi la base ne répond pas, en mots simples, pour les journaux. Jamais l'adresse, un mot de passe ni le message brut de Postgres.

const CAUSES: Record<string, string> = {
  "28P01": "mot de passe refusé. Relancez la migration avec --roles, avec les mêmes adresses que sur le serveur",
  "28000": "rôle refusé ou absent. Relancez la migration avec --roles",
  "3D000": "ce nom de base n'existe pas",
  "42P01": "les tables manquent. Lancez la migration sur cette base",
  "3F000": "les tables manquent. Lancez la migration sur cette base",
  "42501": "ce rôle n'a pas les droits. L'adresse doit utiliser architect_app ou architect_auth, comme son nom l'indique",
  ENOTFOUND: "l'hôte de l'adresse est introuvable",
  ECONNREFUSED: "l'hôte refuse la connexion",
  ETIMEDOUT: "l'hôte ne répond pas",
};
export const causeBase = (e: unknown): string => {
  const code = e && typeof e === "object" && "code" in e && typeof e.code === "string" ? e.code : "";
  return CAUSES[code] ?? `échec${code ? `, code ${code}` : ""}`;
};

/** Une table lue avec chaque adresse. Rend une phrase par adresse en défaut. */
export async function examinerBase(): Promise<string[]> {
  const essais = [["DATABASE_URL", "select 1 from platform_settings limit 1"], ["DATABASE_URL_AUTH", "select 1 from verifications limit 1"]] as const;
  const lus = await Promise.all(
    essais.map(async ([nom, requete]) => {
      let c: Client | undefined;
      try {
        c = new Client({ connectionString: adresse(nom), connectionTimeoutMillis: 8_000 });
        await c.connect();
        await c.query(requete);
        return null;
      } catch (e) {
        return `${nom} : ${causeBase(e)}`;
      } finally {
        await c?.end().catch(() => undefined);
      }
    }),
  );
  return lus.filter((x) => x !== null);
}
