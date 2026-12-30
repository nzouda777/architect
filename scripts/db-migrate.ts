// pnpm db:migrate            applique les migrations avec DATABASE_URL_DIRECT, puis les données du socle. Va aussi en production
// pnpm db:migrate --roles    donne aussi leur mot de passe à architect_app et architect_auth (automatique en local)
import { adresse, hoteLocal } from "../src/server/db/adresses";
import { donnerMotsDePasse, migrer } from "./postgres-local";

const direct = adresse("DATABASE_URL_DIRECT");
await migrer(direct);
if (process.argv.includes("--roles") || hoteLocal(direct)) await donnerMotsDePasse(direct, [adresse("DATABASE_URL"), adresse("DATABASE_URL_AUTH")]);
console.log("Migrations et socle à jour.");
