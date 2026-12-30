import { Client } from "pg";
import { adresse, hoteLocal } from "../../../src/server/db/adresses";

/**
 * Les fichiers de test tournent en même temps. Deux d'entre eux modifient la classe 4e A de Mélanie : chacun son tour.
 * Le verrou appartient à la connexion : il tombe tout seul si le test s'arrête net.
 */
export async function attendreMonTour(): Promise<() => Promise<void>> {
  const url = adresse("DATABASE_URL_DIRECT");
  if (!hoteLocal(url)) throw new Error("Les tests e2e ne touchent que la base locale.");
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query("select pg_advisory_lock(hashtext('e2e:classe-4e-A'))");
  return () => c.end();
}
