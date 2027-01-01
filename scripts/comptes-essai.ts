// pnpm demo:creer              démonstration et comptes d'essai dans Neon (adresse lue dans `.env`), après confirmation
// pnpm demo:creer --dev        la même chose dans la base de l'ordinateur. `pnpm comptes:essai` est son autre nom
//   neuf                       ajoute un enseignant et un parent tout neufs, sans classe ni enfant, pour les premiers pas
//   double                     oublie l'application d'authentification du compte d'administration (téléphone perdu)
//
// Les mots de passe sont tirés au hasard à chaque lancement et écrits dans un fichier que Git ignore, jamais dans le terminal.
// Seulement pour des adresses inventées en @exemple.ca. Pour tout enlever : pnpm demo:retirer.
import { createHash, randomBytes, randomInt } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { hashPassword } from "better-auth/crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { hoteLocal } from "../src/server/db/adresses";
import { semer } from "../src/server/db/demo";
import * as schema from "../src/server/db/schema";
import { redigerGuide } from "./comptes-essai-guide";
import { choisirBase, direEchec, nommerBase, ouvrirTerminal, resumerBase } from "./terminal";

const MINUTES = 15;
type Espace = "enseignant" | "famille" | "ecole";
export interface CompteEssai {
  profil: string;
  courriel: string;
  detail: string;
  motDePasse: string;
  /** Pour les parcours automatiques. La personne, elle, se sert du mot de passe. */
  lien: string;
}
const DEMO: { profil: string; courriel: string; detail: string; espace: Espace | null }[] = [
  { profil: "Enseignant", courriel: "melanie.gagnon@exemple.ca", detail: "Mélanie Gagnon, classe 4e A", espace: "enseignant" },
  { profil: "Famille", courriel: "nadia@exemple.ca", detail: "Nadia Keïta, deux enfants", espace: "famille" },
  { profil: "École", courriel: "karim.haddad@exemple.ca", detail: "Karim Haddad, direction de l'École des Érables", espace: "ecole" },
  { profil: "Admin", courriel: "camille.tremblay@exemple.ca", detail: "Camille Tremblay, tous les droits", espace: null },
];

// Sans 0, 1, i, l ni o : facile à recopier. Soixante bits environ.
const LETTRES = "abcdefghjkmnpqrstuvwxyz23456789";
const tirer = () => Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => LETTRES[randomInt(LETTRES.length)]).join("")).join("-");

export async function preparer(direct: string, site: string, o: { neuf?: boolean; double?: boolean } = {}): Promise<{ comptes: CompteEssai[]; vraisComptes: boolean }> {
  const c = new Client({ connectionString: direct });
  await c.connect();
  try {
    const db = drizzle(c, { schema });
    return await db.transaction(async (tx) => {
      // Un vrai compte dans la base : ce n'est plus une base d'essai. Rien n'y est semé, et personne n'y devient administrateur par un lien affiché.
      const vraisComptes = (await tx.execute(sql`select 1 from users u where email not like '%@exemple.ca' and not exists (select 1 from staff_roles r where r.user_id = u.id and r.revoked_at is null) limit 1`)).rows.length > 0;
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

      const motDePasse = async (courriel: string) => {
        const mot = tirer();
        await tx.execute(sql`insert into accounts (account_id, provider_id, user_id, password) select id::text, 'credential', id, ${await hashPassword(mot)} from users where email = ${courriel}
          on conflict (provider_id, account_id) do update set password = excluded.password, updated_at = now()`);
        return mot;
      };

      const comptes: CompteEssai[] = [];
      for (const { espace, ...d } of DEMO) {
        if (espace === null) {
          if (vraisComptes) continue;
          // La démonstration dit « double vérification active », sans application derrière : la première entrée en configure une vraie.
          if (o.double) await tx.execute(sql`delete from two_factor where user_id = (select id from users where email = ${d.courriel})`);
          await tx.execute(sql`update users u set two_factor_enabled = false where email = ${d.courriel} and not exists (select 1 from two_factor f where f.user_id = u.id)`);
        }
        comptes.push({ ...d, motDePasse: await motDePasse(d.courriel), lien: await lien(d.courriel, espace) });
      }
      const neufs = [["enseignant", "Enseignant neuf", "Alex Essai"], ["famille", "Famille neuve", "Dominique Essai"]] as const;
      if (o.neuf || !(await tx.execute(sql`select 1 from users where email like 'essai.%@exemple.ca' limit 1`)).rows.length) {
        const marque = randomBytes(3).toString("hex");
        for (const [espace, , nom] of neufs) {
          const courriel = `essai.${espace}.${marque}@exemple.ca`;
          await tx.execute(sql`insert into users (name, email, email_canonical, email_verified, status, spaces) values (${nom}, ${courriel}, ${courriel}, true, 'actif', array[${espace}]::text[])`);
        }
      }
      // Les plus récents d'abord.
      for (const [espace, profil, nom] of neufs)
        for (const { email } of (await tx.execute<{ email: string }>(sql`select email from users where email like ${`essai.${espace}.%@exemple.ca`} and status = 'actif' order by created_at desc limit 5`)).rows)
          comptes.push({ profil, courriel: email, detail: `${nom}, compte vide`, motDePasse: await motDePasse(email), lien: await lien(email, espace) });
      return { comptes, vraisComptes };
    });
  } finally {
    await c.end();
  }
}

async function lancer() {
  const { direct, dev: local, reste: options } = choisirBase(process.argv.slice(2));
  if (options.some((x) => x !== "neuf" && x !== "double")) throw new Error("Refusé : les options sont « --dev », « neuf » et « double ».");
  const brut = process.env.APP_URL || (local ? "http://localhost:3100" : "");
  if (!URL.canParse(brut)) throw new Error("Refusé : APP_URL doit être l'adresse du site, avec https://");
  const site = new URL(brut).origin;
  if (hoteLocal(site) !== local) throw new Error(`Refusé : la base est ${local ? "sur cet ordinateur" : "en ligne"}, mais APP_URL vise ${local ? "un site en ligne" : "cet ordinateur"}.`);
  if (!local && process.env.DEMO_AUTORISEE !== "1") {
    const terminal = ouvrirTerminal();
    try {
      console.log(`Base : ${nommerBase(direct)}\nSite : ${site}\nLa commande ajoute l'école, les élèves et les comptes inventés, s'ils manquent, et change les mots de passe d'essai.`);
      if ((await terminal.lire("Continuer ? Écrivez OUI : ")).trim() !== "OUI") return console.log("Rien n'est fait.");
    } finally {
      terminal.fermer();
    }
  }
  const { comptes, vraisComptes } = await preparer(direct, site, { neuf: options.includes("neuf"), double: options.includes("double") });
  const fichier = local ? "COMPTES-ESSAI.md" : "COMPTES-ESSAI-EN-LIGNE.md";
  writeFileSync(join(process.cwd(), fichier), redigerGuide({ site, comptes, local }), { mode: 0o600 });
  console.log(`${comptes.length} comptes prêts. Courriels, mots de passe et parcours : ${fichier}\nConnexion : ${site}/connexion\nRelu dans ${nommerBase(direct)} : ${await resumerBase(direct)}`);
  if (vraisComptes) console.log("Pas de compte admin d'essai : cette base contient de vrais comptes. Utilisez « pnpm admin:creer ».");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await lancer().catch(direEchec);
