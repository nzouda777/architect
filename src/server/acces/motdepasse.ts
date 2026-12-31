import "server-only";
import { randomInt, timingSafeEqual } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { courrierPret } from "@/server/courrier";
import { consoleOuverte } from "@/server/courrier/console";
import { baseAuth, t, type Tx } from "@/server/db";
import { nettoyerCourriel } from "@/server/securite/courriel";
import { empreinte, empreinteJeton, estJeton, nouveauJeton } from "@/server/securite/empreintes";
import { journaliser } from "@/server/securite/journal";
import { enEntretien } from "@/server/securite/drapeaux";
import { limiter, oublierEssais } from "@/server/securite/limiter";
import { fermerAutres } from "./appareils";
import { auth, creerLien } from "./auth";
import { cheminInterne, CHEMINS, espaceDuChemin, type Espace } from "./chemins";
import { adressePage, ecrire } from "./courriels";
import { lireAdulte, type Adulte } from "./identite";
import { appareilConnu, consommer, estDeLEquipe, finirConnexion, refuserEssai, type Bloque, type LienOuvert } from "./liens";
import { motDevinable } from "./motdepasse-regles";
import { navigateur, type Visite } from "./visite";

// Courriel et mot de passe, puis un code à six chiffres reçu par courriel. Deux preuves : un mot de passe volé seul n'ouvre rien.
// Le mot de passe est facultatif : le lien par courriel marche toujours, et sert aussi quand on l'a oublié.

const MINUTES = 10;
const CREDENTIEL = "credential";

const empreinteDe = async (userId: string): Promise<string | null> => (await baseAuth().select({ mot: t.accounts.password }).from(t.accounts).where(and(eq(t.accounts.userId, userId), eq(t.accounts.providerId, CREDENTIEL))).limit(1))[0]?.mot ?? null;
export const aMotDePasse = async (userId: string): Promise<boolean> => (await empreinteDe(userId)) !== null;

let factice: Promise<string> | undefined;
/** Même durée, que le compte existe ou non. */
async function comparer(attendu: string | null, mot: string): Promise<boolean> {
  const bon = await verifyPassword({ hash: attendu ?? (await (factice ??= hashPassword(nouveauJeton()))), password: mot.normalize("NFKC") });
  return bon && attendu !== null;
}

const note = z.object({ compte: z.uuid(), courriel: z.string(), code: z.string(), voulu: z.enum(["enseignant", "famille", "ecole"]).nullable(), suite: z.string().nullable() });
type Note = z.infer<typeof note>;
const cle = (ticket: string) => `code-connexion:${empreinteJeton(ticket)}`;

/** Pendant l'entretien, seule l'équipe entre. */
const ferme = async (userId: string) => (await enEntretien()) && !(await estDeLEquipe(userId));

export type DemandeCode = { etat: "code"; finir: () => Promise<void> } | { etat: "faux" } | { etat: "sans_courriel" } | { etat: "entretien" } | Bloque;

/** Première preuve. `equipe` : la porte `/magicboard`, fermée à tout autre compte avec la même réponse qu'un mot de passe faux. La réponse est la même pour un courriel inconnu, un mot de passe faux ou un compte sans mot de passe. */
export async function commencerParMotDePasse(v: Visite, d: { courriel: string; mot: string; voulu: Espace | null; suite: string | null; equipe?: boolean }): Promise<DemandeCode> {
  const courriel = nettoyerCourriel(d.courriel)?.courriel ?? "";
  const espace = d.equipe ? "admin" : (d.voulu ?? "public");
  const [compte] = courriel ? await baseAuth().select({ id: t.users.id }).from(t.users).where(and(eq(t.users.email, courriel), inArray(t.users.status, ["actif", "invite"]))).limit(1) : [];
  const cles = { reseau: v.reseau.cle, courriel, connu: await appareilConnu(compte?.id, navigateur(v)) };
  const limite = await limiter("motdepasse.essai", cles);
  if (!limite.autorise) return refuserEssai(v, limite, { espace, courriel, userId: compte?.id });
  const bon = await comparer(compte ? await empreinteDe(compte.id) : null, d.mot);
  if (!bon || !compte || (d.equipe && !(await estDeLEquipe(compte.id)))) {
    await journaliser({ raison: "code_faux", espace, courriel, userId: compte?.id, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "faux" };
  }
  if (await ferme(compte.id)) return { etat: "entretien" };
  if (!courrierPret() && !consoleOuverte("codeConnexion", courriel)) return { etat: "sans_courriel" };
  // Chaque mot de passe juste envoie un courriel : même plafond que les liens.
  const envois = await limiter("lien.demande", cles);
  if (!envois.autorise) return refuserEssai(v, envois, { espace, courriel, userId: compte.id });
  // Le compteur du réseau reste : un compte à soi n'efface pas les essais faits sur d'autres.
  await oublierEssais("motdepasse.essai", { ...cles, reseau: "" });

  const ticket = nouveauJeton();
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await baseAuth().insert(t.verifications).values({
    identifier: cle(ticket),
    value: JSON.stringify({ compte: compte.id, courriel, code: empreinte("code-courriel", ticket, code), voulu: d.voulu, suite: d.equipe ? CHEMINS.admin : cheminInterne(d.suite) } satisfies Note),
    expiresAt: new Date(Date.now() + MINUTES * 60_000),
  });
  v.poser("code", ticket);
  return {
    etat: "code",
    finir: async () => {
      await journaliser({ raison: "lien_demande", espace, courriel, userId: compte.id, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
      await ecrire("codeConnexion", courriel, { code, minutes: MINUTES });
    },
  };
}

async function lireNote(v: Visite): Promise<{ ticket: string; note: Note } | null> {
  const ticket = v.lire("code");
  if (!ticket || !estJeton(ticket)) return null;
  const [l] = await baseAuth().select({ valeur: t.verifications.value }).from(t.verifications).where(and(eq(t.verifications.identifier, cle(ticket)), gt(t.verifications.expiresAt, sql`now()`))).limit(1);
  const lu = l ? note.safeParse(JSON.parse(l.valeur)) : null;
  return lu?.success ? { ticket, note: lu.data } : null;
}
/** L'adresse qui a reçu le code, pour ce navigateur seulement. `console` : aucun courriel n'est parti, le code est dans la console du serveur. */
export async function codeAttendu(v: Visite): Promise<{ courriel: string; console: boolean; equipe: boolean } | null> {
  const n = (await lireNote(v))?.note;
  return n ? { courriel: n.courriel, console: consoleOuverte("codeConnexion", n.courriel), equipe: n.voulu === null && n.suite !== null && espaceDuChemin(n.suite) === "admin" } : null;
}

export type CodeLu = LienOuvert | { etat: "faux" } | { etat: "recommencer" };

/** Seconde preuve. Un code sert une fois ; cinq erreurs ferment ce navigateur un moment. */
export async function finirParCode(v: Visite, code: string): Promise<CodeLu> {
  const lu = await lireNote(v);
  if (!lu) return { etat: "recommencer" };
  const { ticket, note: n } = lu;
  const limite = await limiter("code.courriel", { jeton: empreinteJeton(ticket) });
  if (!limite.autorise) return refuserEssai(v, limite, { espace: n.voulu ?? "public", courriel: n.courriel, userId: n.compte });
  const recu = Buffer.from(empreinte("code-courriel", ticket, code));
  const bon = Buffer.from(n.code);
  if (recu.length !== bon.length || !timingSafeEqual(recu, bon)) {
    await journaliser({ raison: "code_faux", espace: n.voulu ?? "public", courriel: n.courriel, userId: n.compte, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "faux" };
  }
  if (await ferme(n.compte)) return { etat: "entretien" };
  // Deux envois en même temps : la base n'en laisse passer qu'un.
  if (!(await baseAuth().delete(t.verifications).where(eq(t.verifications.identifier, cle(ticket))).returning({ id: t.verifications.id })).length) return { etat: "recommencer" };
  v.effacer("code");
  // L'adresse a pu changer entre les deux étapes : le code ne vaut que pour celle qui l'a reçu.
  const [compte] = await baseAuth().select({ id: t.users.id }).from(t.users).where(and(eq(t.users.id, n.compte), eq(t.users.email, n.courriel))).limit(1);
  if (!compte) return { etat: "recommencer" };
  // La personne lit bien ses courriels : ses demandes ne comptent plus.
  for (const connu of ["", navigateur(v)]) await oublierEssais("lien.demande", { courriel: n.courriel, reseau: "", connu });
  if (!(await consommer(v, await creerLien(n.courriel, undefined, v.entetes))).ok) return { etat: "mort", raison: "compte_ferme" };
  await marquerVerifiee(v);
  v.effacer("pause");
  return finirConnexion(v, { espaces: [], voulu: n.voulu, suite: n.suite });
}

/** Membre de l'équipe : ses deux preuves sont faites. Le jeton de session change. */
async function marquerVerifiee(v: Visite): Promise<void> {
  const s = await lireAdulte(v);
  if (s.etat !== "ouverte" || !s.adulte.roles.length) return;
  const { headers } = await auth().api.tournerSession({ body: { jeton: s.adulte.jeton, verifiee: true }, headers: v.entetes, returnHeaders: true });
  v.appliquer(headers);
}

/** Équipe entrée par un lien, ou avant un geste grave : son mot de passe est la seconde preuve. Sans application d'authentification seulement. */
export async function confirmerParMotDePasse(v: Visite, a: Adulte, mot: string): Promise<{ etat: "ouvert" } | { etat: "faux" } | Bloque> {
  const limite = await limiter("double.verification", { compte: a.userId });
  if (!limite.autorise) return refuserEssai(v, limite, { espace: "admin", courriel: a.courriel, userId: a.userId });
  if (a.doubleActive || !(await comparer(await empreinteDe(a.userId), mot))) {
    await journaliser({ raison: "2fa_faux", espace: "admin", userId: a.userId, courriel: a.courriel, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "faux" };
  }
  await oublierEssais("double.verification", { compte: a.userId });
  await marquerVerifiee(v);
  return { etat: "ouvert" };
}

export type MotChoisi = { etat: "change"; finir: () => Promise<void> } | { etat: "devinable" };

/** Crée ou change le mot de passe. Les autres appareils se reconnectent, et la personne est prévenue par courriel. */
export async function choisirMotDePasse(tx: Tx, a: Adulte, brut: string): Promise<MotChoisi> {
  if (motDevinable(brut, a.courriel)) return { etat: "devinable" };
  const password = await hashPassword(brut.normalize("NFKC"));
  await baseAuth()
    .insert(t.accounts)
    .values({ accountId: a.userId, providerId: CREDENTIEL, userId: a.userId, password })
    .onConflictDoUpdate({ target: [t.accounts.providerId, t.accounts.accountId], set: { password, updatedAt: new Date() } });
  await fermerAutres(tx, a);
  return { etat: "change", finir: async () => void (await ecrire("motDePasseChange", a.courriel, { adresse: adressePage("/contact") })) };
}
