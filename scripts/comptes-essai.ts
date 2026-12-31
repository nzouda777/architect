// pnpm comptes:essai           comptes de démonstration : famille, enseignant, école, administration. Affiche un lien de connexion pour chacun
// pnpm comptes:essai neuf      ajoute un enseignant et un parent tout neufs, sans classe ni enfant, pour les premiers pas
// pnpm comptes:essai double    oublie l'application d'authentification du compte d'administration (téléphone perdu)
//
// Ces adresses sont inventées : aucun courriel ne peut arriver, d'où les liens affichés ici. Seulement pour des comptes en @exemple.ca.
// Base en ligne : DEMO_AUTORISEE=1. Dès qu'un vrai compte existe dans la base, aucun lien d'administration n'est donné.
import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { adresse, hoteLocal } from "../src/server/db/adresses";
import { semer } from "../src/server/db/demo";
import * as schema from "../src/server/db/schema";

const MINUTES = 15;
type Espace = "enseignant" | "famille" | "ecole";
export interface CompteEssai {
  profil: string;
  courriel: string;
  detail: string;
  lien: string;
}
const DEMO: { profil: string; courriel: string; detail: string; espace: Espace | null }[] = [
  { profil: "Enseignant", courriel: "melanie.gagnon@exemple.ca", detail: "Mélanie Gagnon, classe 4e A", espace: "enseignant" },
  { profil: "Famille", courriel: "nadia@exemple.ca", detail: "Nadia Keïta, deux enfants", espace: "famille" },
  { profil: "École", courriel: "karim.haddad@exemple.ca", detail: "Karim Haddad, direction de l'École des Érables", espace: "ecole" },
  { profil: "Admin", courriel: "camille.tremblay@exemple.ca", detail: "Camille Tremblay, tous les droits", espace: null },
];

export async function preparer(direct: string, site: string, o: { neuf?: boolean; double?: boolean } = {}): Promise<{ comptes: CompteEssai[]; vraisComptes: boolean }> {
  const c = new Client({ connectionString: direct });
  await c.connect();
  try {
    const db = drizzle(c, { schema });
    return await db.transaction(async (tx) => {
      // Un vrai compte dans la base : ce n'est plus une base d'essai. Rien n'y est semé, et personne n'y devient administrateur par un lien affiché.
      const vraisComptes = (await tx.execute(sql`select 1 from users where email not like '%@exemple.ca' limit 1`)).rows.length > 0;
      const semes = (await tx.execute(sql`select 1 from users where email = ${DEMO[0]!.courriel}`)).rows.length > 0;
      if (!semes) {
        if (vraisComptes) throw new Error("Refusé : cette base contient de vrais comptes, et pas la démonstration.");
        await semer(tx);
      }

      const lien = async (courriel: string, espace: Espace | null) => {
        const existe = await tx.execute(sql`select 1 from users where email = ${courriel} and status = 'actif'`);
        if (!courriel.endsWith("@exemple.ca") || !existe.rows.length) throw new Error("Refusé : ce compte d'essai est absent ou fermé.");
        const jeton = randomBytes(32).toString("base64url");
        // La base ne garde que l'empreinte, comme pour un lien envoyé par courriel (`src/server/acces/liens.ts`).
        const empreinte = createHash("sha256").update(jeton).digest("base64url");
        await tx.execute(sql`insert into verifications (identifier, value, expires_at) values
          (${`magic-link:${empreinte}`}, ${JSON.stringify({ type: "magic-link", email: courriel })}, now() + make_interval(mins => ${MINUTES})),
          (${`lien-suite:${empreinte}`}, ${JSON.stringify({ espaces: [], voulu: espace, suite: null })}, now() + make_interval(mins => ${MINUTES}))`);
        return `${site}/connexion/entrer#jeton=${jeton}`;
      };

      const comptes: CompteEssai[] = [];
      for (const { espace, ...d } of DEMO) {
        if (espace === null) {
          if (vraisComptes) continue;
          // La démonstration dit « double vérification active », sans application derrière : la première entrée en configure une vraie.
          if (o.double) await tx.execute(sql`delete from two_factor where user_id = (select id from users where email = ${d.courriel})`);
          await tx.execute(sql`update users u set two_factor_enabled = false where email = ${d.courriel} and not exists (select 1 from two_factor f where f.user_id = u.id)`);
        }
        comptes.push({ ...d, lien: await lien(d.courriel, espace) });
      }
      if (o.neuf) {
        const marque = randomBytes(3).toString("hex");
        for (const [espace, profil, nom] of [["enseignant", "Enseignant neuf", "Alex Essai"], ["famille", "Famille neuve", "Dominique Essai"]] as const) {
          const courriel = `essai.${espace}.${marque}@exemple.ca`;
          await tx.execute(sql`insert into users (name, email, email_canonical, email_verified, status, spaces) values (${nom}, ${courriel}, ${courriel}, true, 'actif', array[${espace}]::text[])`);
          comptes.push({ profil, courriel, detail: `${nom}, compte vide`, lien: await lien(courriel, espace) });
        }
      }
      return { comptes, vraisComptes };
    });
  } finally {
    await c.end();
  }
}

async function lancer() {
  const options = process.argv.slice(2);
  if (options.some((x) => x !== "neuf" && x !== "double")) throw new Error("Refusé : les options sont « neuf » et « double ».");
  const direct = adresse("DATABASE_URL_DIRECT");
  const local = hoteLocal(direct);
  if (!local && process.env.DEMO_AUTORISEE !== "1") throw new Error("Refusé : base en ligne. Pour une base de démonstration, ajoutez DEMO_AUTORISEE=1.");
  const brut = process.env.APP_URL || (local ? "http://localhost:3100" : "");
  if (!URL.canParse(brut)) throw new Error("Refusé : APP_URL doit être l'adresse du site, avec https://");
  const site = new URL(brut).origin;
  if (hoteLocal(site) !== local) throw new Error(`Refusé : la base est ${local ? "sur cet ordinateur" : "en ligne"}, mais APP_URL vise ${local ? "un site en ligne" : "cet ordinateur"}.`);
  const { comptes, vraisComptes } = await preparer(direct, site, { neuf: options.includes("neuf"), double: options.includes("double") });
  console.log(`Site : ${site}\nChaque lien marche une fois, pendant ${MINUTES} minutes. Relancez la commande pour en avoir d'autres.\nUn seul compte à la fois par navigateur : ouvrez chaque lien dans une fenêtre privée différente.`);
  for (const x of comptes) console.log(`\n${x.profil}  (${x.detail})\n${x.courriel}\n${x.lien}`);
  if (vraisComptes) console.log("\nAdmin : pas de lien, car cette base contient de vrais comptes. Utilisez « pnpm admin:premier ».");
  else console.log("\nAdmin : la première entrée demande une application d'authentification (Google Authenticator, 1Password…).");
  console.log(`\nÉlève : entrez avec le lien Famille, ouvrez ${site}/profils, touchez Naomi, puis une image.\nEnsuite, elle entre aussi par ${site}/classe, code FORET-28, avec la même image.\n\nPas à pas et parcours à essayer : docs/comptes-essai.md`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await lancer().catch((e: unknown) => {
    // Un message de Postgres peut contenir l'adresse de la base : seulement son code.
    const code = e && typeof e === "object" && "code" in e ? String(e.code) : e instanceof Error && e.cause && typeof e.cause === "object" && "code" in e.cause ? String(e.cause.code) : null;
    console.error(code ? `Échec, rien n'est écrit. Code ${code}.` : e instanceof Error && /^Refusé|manque/.test(e.message) ? e.message : "Échec, rien n'est écrit.");
    process.exitCode = 1;
  });
}
