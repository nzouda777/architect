// pnpm admin:premier
// Le premier compte d'administration, en production. Lancé par le propriétaire, avec DATABASE_URL_DIRECT. Procédure : docs/acces.md.
// Ne marche qu'une fois : ensuite, un administrateur invite les autres dans AdmEquipe. Aucun mot de passe, aucun secret affiché.
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { formeCanonique, masquerCourriel, nettoyerCourriel } from "../src/server/securite/courriel";
import { adresse, hoteLocal } from "../src/server/db/adresses";

export type Resultat = "cree" | "promu" | "existe" | "adresse" | "nom" | "proche" | "ferme";

export async function creerPremier(direct: string, brut: string, nomBrut: string): Promise<Resultat> {
  const net = nettoyerCourriel(brut);
  if (!net) return "adresse";
  const nom = nomBrut.trim();
  if (nom.length < 2 || nom.length > 120 || /[<>@\p{Cc}]/u.test(nom)) return "nom";
  const c = new Client({ connectionString: direct });
  await c.connect();
  try {
    await c.query("begin");
    // Deux lancements en même temps : le second attend, puis voit l'administrateur du premier.
    await c.query("select pg_advisory_xact_lock(727002)");
    const finir = async (r: Resultat, garder = false) => {
      await c.query(garder ? "commit" : "rollback");
      return r;
    };
    if ((await c.query("select 1 from staff_roles where role = 'administration' and revoked_at is null")).rowCount) return await finir("existe");
    const canonique = formeCanonique(net.local, net.domaine);
    const { rows } = await c.query<{ id: string; status: string; email: string }>("select id, status, email from users where email = $1 or email_canonical = $2 for update", [net.courriel, canonique]);
    const compte = rows.find((x) => x.email === net.courriel);
    if (!compte && rows.length) return await finir("proche");
    if (compte && compte.status !== "actif" && compte.status !== "invite") return await finir("ferme");
    let id = compte?.id;
    if (id) {
      // Rien de l'ancien compte n'ouvre l'administration : ni session, ni ancienne application d'authentification.
      await c.query("delete from sessions where user_id = $1", [id]);
      await c.query("delete from two_factor where user_id = $1", [id]);
      await c.query("update users set two_factor_enabled = false, updated_at = now() where id = $1", [id]);
    } else id = (await c.query<{ id: string }>("insert into users (name, email, email_verified, email_canonical, status) values ($1, $2, false, $3, 'invite') returning id", [nom, net.courriel, canonique])).rows[0]!.id;
    await c.query("insert into staff_roles (user_id, role) values ($1, 'administration') on conflict (user_id, role) do update set revoked_at = null, granted_by = null", [id]);
    // Sans adresse de courriel : seulement le compte.
    await c.query("insert into audit_log (actor_kind, action, reason, target_kind, target_id, after) values ('systeme', 'premier_administrateur', 'Commande lancée par le propriétaire', 'compte', $1, $2)", [id, JSON.stringify({ roles: ["administration"], compte: compte ? "existant" : "neuf" })]);
    return await finir(compte ? "promu" : "cree", true);
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    await c.end();
  }
}

const TEXTES: Record<Resultat, string> = {
  cree: "Compte créé.",
  promu: "Ce compte existait : il a maintenant le rôle administration. Ses sessions et son ancienne double vérification sont fermées.",
  existe: "Refusé : il y a déjà un administrateur. Il invite les autres dans Administration, Équipe et droits.",
  adresse: "Refusé : cette adresse n'est pas complète.",
  nom: "Refusé : écrivez un prénom et un nom.",
  proche: "Refusé : un compte a déjà une adresse très proche. Utilisez l'adresse exacte de ce compte.",
  ferme: "Refusé : ce compte est suspendu ou en cours d'effacement.",
};

async function demander() {
  const direct = adresse("DATABASE_URL_DIRECT");
  const clavier = createInterface({ input: process.stdin, output: process.stdout });
  // Demandés ici, pas en paramètres : l'adresse ne reste pas dans l'historique du terminal.
  const lignes = clavier[Symbol.asyncIterator]();
  const lire = async (question: string) => {
    process.stdout.write(question);
    return String((await lignes.next()).value ?? "");
  };
  try {
    console.log(`Base : ${hoteLocal(direct) ? "cet ordinateur" : "EN LIGNE"}.`);
    const courriel = await lire("Courriel : ");
    const nom = await lire("Prénom et nom : ");
    if ((await lire(`Donner tous les droits à ${masquerCourriel(courriel.trim())} ? Écrivez OUI : `)).trim() !== "OUI") {
      console.log("Rien n'est fait.");
      return;
    }
    const r = await creerPremier(direct, courriel, nom);
    console.log(TEXTES[r]);
    if (r === "cree" || r === "promu") console.log("Demandez maintenant un lien sur /connexion. À la première entrée, il faudra une application d'authentification : gardez ses codes de secours.");
    else process.exitCode = 1;
  } finally {
    clavier.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Le message d'une erreur de Postgres peut contenir l'adresse de la base ou des données : seulement son code.
  await demander().catch((e: unknown) => {
    console.error("Échec, rien n'est écrit.", e && typeof e === "object" && "code" in e ? String(e.code) : e instanceof Error && /manque/.test(e.message) ? e.message : "");
    process.exitCode = 1;
  });
}
