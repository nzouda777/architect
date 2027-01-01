// pnpm admin:creer          crée un compte d'administration avec son mot de passe, directement dans Neon (adresse lue dans `.env`)
// pnpm admin:creer --dev    le même, dans la base de l'ordinateur
// Lancé par le propriétaire seulement : il faut DATABASE_URL_DIRECT. Aucun secret n'est affiché. Procédure : docs/acces.md.
import { hashPassword } from "better-auth/crypto";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { formeCanonique, masquerCourriel, nettoyerCourriel } from "../src/server/securite/courriel";
import { motDevinable, MOT_MAX, MOT_MIN } from "../src/server/acces/motdepasse-regles";
import { choisirBase, direEchec, nommerBase, ouvrirTerminal, resumerBase } from "./terminal";

export type Resultat = "cree" | "promu" | "existe" | "adresse" | "nom" | "proche" | "ferme" | "mot";

/** `ajouter` : accepte qu'il y ait déjà un administrateur. `mot` : pose un mot de passe, et le compte est prêt tout de suite. */
export async function creerPremier(direct: string, brut: string, nomBrut: string, o: { mot?: string; ajouter?: boolean } = {}): Promise<Resultat> {
  const net = nettoyerCourriel(brut);
  if (!net) return "adresse";
  const nom = nomBrut.trim();
  if (nom.length < 2 || nom.length > 120 || /[<>@\p{Cc}]/u.test(nom)) return "nom";
  if (o.mot !== undefined && (o.mot.length < MOT_MIN || o.mot.length > MOT_MAX || motDevinable(o.mot, net.courriel))) return "mot";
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
    if (!o.ajouter && (await c.query("select 1 from staff_roles where role = 'administration' and revoked_at is null")).rowCount) return await finir("existe");
    const canonique = formeCanonique(net.local, net.domaine);
    const { rows } = await c.query<{ id: string; status: string; email: string }>("select id, status, email from users where email = $1 or email_canonical = $2 for update", [net.courriel, canonique]);
    const compte = rows.find((x) => x.email === net.courriel);
    if (!compte && rows.length) return await finir("proche");
    if (compte && compte.status !== "actif" && compte.status !== "invite") return await finir("ferme");
    let id = compte?.id;
    if (id) {
      // Rien de l'ancien compte n'ouvre l'administration : ni session, ni ancienne application d'authentification, ni mot de passe.
      await c.query("delete from sessions where user_id = $1", [id]);
      await c.query("delete from two_factor where user_id = $1", [id]);
      await c.query("delete from accounts where user_id = $1 and provider_id = 'credential'", [id]);
      await c.query("update users set two_factor_enabled = false, updated_at = now() where id = $1", [id]);
    } else id = (await c.query<{ id: string }>("insert into users (name, email, email_verified, email_canonical, status) values ($1, $2, false, $3, 'invite') returning id", [nom, net.courriel, canonique])).rows[0]!.id;
    if (o.mot !== undefined) {
      await c.query("insert into accounts (account_id, provider_id, user_id, password) values ($1::uuid::text, 'credential', $1::uuid, $2)", [id, await hashPassword(o.mot.normalize("NFKC"))]);
      // Le code envoyé à chaque entrée prouve l'adresse : elle n'a pas besoin d'un lien de plus.
      await c.query("update users set status = 'actif', email_verified = true, updated_at = now() where id = $1", [id]);
    }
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
  existe: "Refusé : il y a déjà un administrateur. Rien n'est fait.",
  adresse: "Refusé : cette adresse n'est pas complète.",
  nom: "Refusé : écrivez un prénom et un nom.",
  proche: "Refusé : un compte a déjà une adresse très proche. Utilisez l'adresse exacte de ce compte.",
  mot: `Refusé : il faut ${MOT_MIN} caractères au moins, et rien de facile à deviner.`,
  ferme: "Refusé : ce compte est suspendu ou en cours d'effacement.",
};

async function demander() {
  const { direct, dev } = choisirBase(process.argv.slice(2));
  // Demandés ici, pas en paramètres : ni l'adresse ni le mot de passe ne restent dans l'historique du terminal.
  const terminal = ouvrirTerminal();
  try {
    console.log(`Base : ${nommerBase(direct)}`);
    const courriel = await terminal.lire("Courriel : ");
    const nom = await terminal.lire("Prénom et nom : ");
    const mot = await terminal.lireSecret(`Mot de passe, ${MOT_MIN} caractères au moins (il ne s'affiche pas) : `);
    if ((await terminal.lireSecret("Encore une fois : ")) !== mot) {
      console.log("Les deux mots de passe sont différents. Rien n'est fait.");
      return;
    }
    if ((await terminal.lire(`Donner tous les droits à ${masquerCourriel(courriel.trim())} ? Écrivez OUI : `)).trim() !== "OUI") {
      console.log("Rien n'est fait.");
      return;
    }
    let r = await creerPremier(direct, courriel, nom, { mot });
    if (r === "existe" && (await terminal.lire("Il y a déjà un administrateur. En ajouter un autre ? Écrivez AJOUTER : ")).trim() === "AJOUTER") r = await creerPremier(direct, courriel, nom, { mot, ajouter: true });
    console.log(TEXTES[r]);
    console.log(`Relu dans ${nommerBase(direct)} : ${await resumerBase(direct)}`);
    if (r === "cree" || r === "promu") console.log(`Entrez sur ${dev ? "http://localhost:3100" : "votre site en ligne, à la page "}/magicboard avec ce courriel et ce mot de passe. Un code à six chiffres arrive par courriel.\nSans Resend, il s'affiche ici : ${dev ? "le terminal de « pnpm dev »" : "les journaux de Vercel (Logs)"}.`);
    else process.exitCode = 1;
  } finally {
    terminal.fermer();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await demander().catch(direEchec);
