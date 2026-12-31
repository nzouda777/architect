// Accès direct à la base locale, côté test seulement. Sert à préparer une situation, jamais à ouvrir une session.
import { createHash, randomBytes } from "node:crypto";
import { Client } from "pg";
import { adresse, hoteLocal } from "../../../src/server/db/adresses";

export async function base<T>(faire: (c: Client) => Promise<T>): Promise<T> {
  const url = adresse("DATABASE_URL_DIRECT");
  if (!hoteLocal(url)) throw new Error("Les tests e2e ne touchent que la base locale.");
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    return await faire(c);
  } finally {
    await c.end();
  }
}
/** Tous les navigateurs de test partagent le même réseau : on remet les compteurs à zéro entre deux situations. */
export const oublierLesEssais = () => base((c) => c.query("delete from rate_limits"));

/** Un jeton neuf et son empreinte, comme ceux de l'application. */
export const jetonNeuf = () => {
  const jeton = randomBytes(32).toString("base64url");
  return { jeton, empreinte: createHash("sha256").update(jeton).digest("base64url") };
};
export const eleveDemo = (prenom: string, initiale: string) => base(async (c) => (await c.query<{ id: string }>("select id from students where first_name = $1 and last_initial = $2", [prenom, initiale])).rows[0]!.id);

/** Remet la double vérification à zéro, comme le fait une autre personne de l'administration. */
export const sansDouble = (courriel: string) =>
  base(async (c) => {
    await c.query("delete from accounts where provider_id = 'credential' and user_id = (select id from users where email = $1)", [courriel]);
    await c.query("delete from two_factor where user_id = (select id from users where email = $1)", [courriel]);
    await c.query("update users set two_factor_enabled = false where email = $1", [courriel]);
  });
