// pnpm db:seed    crée le monde des maquettes. Relançable sans doublon. Refuse la production et toute base qui contient de vrais comptes.
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Client } from "pg";
import { adresse, hoteLocal } from "../src/server/db/adresses";
import * as schema from "../src/server/db/schema";
import { semer } from "../src/server/db/demo";
import { semerStripeDemo } from "./stripe-demo";

const refuser = (raison: string): never => {
  console.error(`Refusé : ${raison}`);
  process.exit(1);
};

if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") refuser("les données de démonstration ne vont jamais en production.");
const direct = adresse("DATABASE_URL_DIRECT");
if (!hoteLocal(direct) && process.env.DEMO_AUTORISEE !== "1") refuser("base distante. Pour une branche de prévisualisation, ajoutez DEMO_AUTORISEE=1.");

const client = new Client({ connectionString: direct });
await client.connect();
try {
  const db = drizzle(client, { schema });
  const roles = await db.execute<{ ok: boolean }>(sql`select rolsuper or rolbypassrls as ok from pg_roles where rolname = current_user`);
  if (!roles.rows[0]?.ok) refuser("DATABASE_URL_DIRECT doit utiliser le rôle de migration.");
  const vrais = await db.execute<{ n: number }>(sql`select count(*)::int as n from users u where email not like '%@exemple.ca' and not exists (select 1 from staff_roles r where r.user_id = u.id and r.revoked_at is null)`);
  if (vrais.rows[0]!.n > 0) refuser("cette base contient des comptes réels.");
  await db.transaction((tx) => semer(tx));
  if (hoteLocal(direct)) semerStripeDemo();
  const n = await db.execute<{ eleves: number; adultes: number; parties: number }>(sql`select (select count(*)::int from students) as eleves, (select count(*)::int from users) as adultes, (select count(*)::int from attempts) as parties`);
  console.log(`Démonstration prête : ${n.rows[0]!.eleves} élèves, ${n.rows[0]!.adultes} adultes, ${n.rows[0]!.parties} parties.`);
} finally {
  await client.end();
}
