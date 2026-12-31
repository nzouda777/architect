import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { courrierPret } from "@/server/courrier";
import { consoleOuverte } from "@/server/courrier/console";
import { avecAdulte, baseAuth, t } from "@/server/db";
import { masquerCourriel, nettoyerCourriel, verifierCourriel, type RefusCourriel } from "@/server/securite/courriel";
import { enEntretien, estArrete } from "@/server/securite/drapeaux";
import { empreinteJeton, estJeton } from "@/server/securite/empreintes";
import { journaliser, type EspaceJournal, type Raison } from "@/server/securite/journal";
import { limiter, type Limite } from "@/server/securite/limiter";
import { auth, codeErreur, creerLien } from "./auth";
import { apresConnexion } from "./appareils";
import { CHEMINS, cheminInterne, destination, type Espace } from "./chemins";
import { adressePage, ecrire } from "./courriels";
import { lireAdulte } from "./identite";
import { navigateur, type Visite } from "./visite";

export type Bloque = { etat: "bloque"; attendreSecondes: number };
/** Pose la durée réelle pour CptBloque et note l'essai. */
export async function refuserEssai(v: Visite, l: Extract<Limite, { autorise: false }>, e: { espace: EspaceJournal; courriel?: string | null; sujet?: string; userId?: string }): Promise<Bloque> {
  v.poser("pause", String(Date.now() + l.attendreSecondes * 1000));
  await journaliser({ raison: l.cause === "reseau_bloque" ? "reseau_bloque" : "trop_dessais", ...e, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
  return { etat: "bloque", attendreSecondes: l.attendreSecondes };
}

/** Ce navigateur a-t-il déjà ouvert ce compte ? Il garde alors son propre compteur de demandes. */
export async function appareilConnu(userId: string | undefined, appareil: string): Promise<string> {
  if (!userId) return "";
  const [l] = await baseAuth().select({ id: t.knownDevices.id }).from(t.knownDevices).where(and(eq(t.knownDevices.userId, userId), eq(t.knownDevices.deviceHash, appareil))).limit(1);
  return l ? appareil : "";
}

const suiteLien = z.object({ espaces: z.array(z.enum(["enseignant", "famille"])).max(2).default([]), voulu: z.enum(["enseignant", "famille", "ecole"]).nullable().default(null), suite: z.string().nullable().default(null), nom: z.string().max(120).optional() });
type SuiteLien = z.input<typeof suiteLien>;
const temoinLien = z.object({ courriel: z.string().max(254), empreinte: z.string(), voulu: z.enum(["enseignant", "famille", "ecole"]).nullable(), inscription: z.object({ nom: z.string().max(120), espace: z.enum(["enseignant", "famille"]) }).nullable(), suite: z.string().nullable() });
type TemoinLien = z.infer<typeof temoinLien>;

function lireTemoin<T>(v: Visite, nom: "lien" | "refus", forme: z.ZodType<T>): T | null {
  try {
    const lu = forme.safeParse(JSON.parse(v.lire(nom) ?? "null"));
    return lu.success ? lu.data : null;
  } catch {
    return null;
  }
}
export const lireTemoinLien = (v: Visite): TemoinLien | null => lireTemoin(v, "lien", temoinLien);
/** Une demande arrêtée par l'adresse : CptMail la reprend en entier, avec la nouvelle adresse. */
export const lireTemoinRefus = (v: Visite) => lireTemoin(v, "refus", temoinLien.omit({ empreinte: true }));

/** Écrit une trace courte dans `verifications` : effacée par la tâche de nuit. */
const noter = (identifier: string, value: string, secondes: number) => baseAuth().insert(t.verifications).values({ identifier, value, expiresAt: new Date(Date.now() + secondes * 1000) });
const lireNote = async (identifier: string) => (await baseAuth().select({ valeur: t.verifications.value }).from(t.verifications).where(and(eq(t.verifications.identifier, identifier), gt(t.verifications.expiresAt, sql`now()`))).limit(1))[0]?.valeur;

export interface Demande {
  courriel: string;
  voulu: Espace | null;
  suite?: string | null;
  /** Présent : la personne crée un compte. */
  inscription?: { nom: string; espace: "enseignant" | "famille" } | null;
}
export type ResultatDemande = { etat: "envoye"; finir: () => Promise<void> } | { etat: "refuse"; raison: RefusCourriel; domaine: string | null } | { etat: "arrete" } | { etat: "sans_courriel" } | Bloque;

/**
 * Demande un lien. La réponse, sa durée et l'écran sont les mêmes que le compte existe ou non : ce qui dépend du compte
 * se passe dans `finir()`, après la réponse, et seule la boîte de courriel apprend la vérité.
 */
export async function demanderLien(v: Visite, d: Demande): Promise<ResultatDemande> {
  const net = nettoyerCourriel(d.courriel);
  const espace = d.voulu ?? d.inscription?.espace ?? "public";
  if (!net) return { etat: "refuse", raison: "invalide", domaine: null };
  // La même réponse pour tout le monde, avant de regarder si un compte existe.
  if (!courrierPret() && (d.inscription || !consoleOuverte("lien", net.courriel))) return { etat: "sans_courriel" };
  const appareil = navigateur(v);
  if (d.inscription) {
    if (await estArrete("inscription")) return { etat: "arrete" };
    const l = await limiter("compte.inscription", { reseau: v.reseau.cle, appareil });
    if (!l.autorise) return refuserEssai(v, l, { espace, courriel: net.courriel });
  }
  const [compte] = await baseAuth().select({ id: t.users.id, etat: t.users.status }).from(t.users).where(eq(t.users.email, net.courriel)).limit(1);
  const limite = await limiter("lien.demande", { reseau: v.reseau.cle, courriel: net.courriel, connu: await appareilConnu(compte?.id, appareil) });
  // Rattaché au compte s'il existe : la personne le voit dans ses connexions, et l'équipe peut la débloquer.
  if (!limite.autorise) return refuserEssai(v, limite, { espace, courriel: net.courriel, userId: compte?.id });

  // Même contrôle avec ou sans compte : le refus ne révèle que le domaine, que la personne vient de taper.
  // Compte de démonstration sans service de courriel : son adresse inventée n'a pas de serveur, et rien n'y part.
  const verdict = !courrierPret() && compte ? { accepte: true as const, courriel: net.courriel, canonique: net.courriel } : await verifierCourriel(net.courriel);
  if (!verdict.accepte) {
    await journaliser({ raison: "domaine_refuse", espace, courriel: net.courriel, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    v.poser("refus", JSON.stringify({ courriel: net.courriel, voulu: d.voulu, inscription: d.inscription ?? null, suite: cheminInterne(d.suite) } satisfies Omit<TemoinLien, "empreinte">));
    return { etat: "refuse", raison: verdict.raison, domaine: verdict.domaine };
  }

  const suite = cheminInterne(d.suite);
  // Le jeton naît ici, avant de savoir si le compte existe : le témoin du navigateur est pareil dans les deux cas.
  const jeton = await creerLien(net.courriel, d.inscription?.nom, v.entetes);
  const empreinte = empreinteJeton(jeton);
  v.poser("lien", JSON.stringify({ courriel: net.courriel, empreinte, voulu: d.voulu, inscription: d.inscription ?? null, suite } satisfies TemoinLien));

  v.effacer("refus");

  const finir = async () => {
    const effacer = () => baseAuth().delete(t.verifications).where(eq(t.verifications.identifier, `magic-link:${empreinte}`));
    await journaliser({ raison: "lien_demande", espace, courriel: net.courriel, userId: compte?.id, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    if (compte?.etat === "suspendu" || compte?.etat === "ferme") {
      await effacer();
      await ecrire("compteFerme", net.courriel, { adresse: adressePage("/contact") });
    } else if (!compte && !d.inscription) {
      await effacer();
      await ecrire("sansCompte", net.courriel, { adresse: adressePage(CHEMINS.inscription) });
    } else if (!compte && (await baseAuth().select({ id: t.users.id }).from(t.users).where(eq(t.users.emailCanonical, verdict.canonique)).limit(1)).length) {
      await effacer();
      await ecrire("autreAdresse", net.courriel, { adresse: adressePage(CHEMINS.connexion) });
    } else {
      await noter(`lien-suite:${empreinte}`, JSON.stringify({ espaces: d.inscription ? [d.inscription.espace] : [], voulu: d.voulu ?? d.inscription?.espace ?? null, suite, nom: d.inscription?.nom } satisfies SuiteLien), 15 * 60);
      await ecrire(compte ? "lien" : "bienvenue", net.courriel, { adresse: adressePage(CHEMINS.entrer, jeton) }, `lien-${empreinte}`);
    }
  };
  return { etat: "envoye", finir };
}

/** « Renvoyer le lien » : même demande, depuis le témoin de ce navigateur. */
export async function renvoyerLien(v: Visite): Promise<ResultatDemande | { etat: "oublie" }> {
  const avant = lireTemoinLien(v);
  return avant ? demanderLien(v, { courriel: avant.courriel, voulu: avant.voulu, suite: avant.suite, inscription: avant.inscription }) : { etat: "oublie" };
}

export type LienLu = { etat: "valide"; memeNavigateur: boolean; courriel: string } | { etat: "mort"; raison: "jeton_expire" | "jeton_utilise" } | Bloque;

/** Regarde un lien sans le consommer. */
export async function examinerLien(v: Visite, jeton: string): Promise<LienLu> {
  const empreinte = estJeton(jeton) ? empreinteJeton(jeton) : "invalide";
  const limite = await limiter("lien.ouverture", { jeton: empreinte, reseau: v.reseau.cle });
  if (!limite.autorise) return refuserEssai(v, limite, { espace: "public" });
  const valeur = await lireNote(`magic-link:${empreinte}`);
  const courriel = valeur ? z.object({ email: z.string() }).safeParse(JSON.parse(valeur)).data?.email : undefined;
  if (!courriel) {
    const raison: Raison = (await lireNote(`lien-utilise:${empreinte}`)) ? "jeton_utilise" : "jeton_expire";
    await journaliser({ raison, espace: "public", courriel: lireTemoinLien(v)?.courriel, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "mort", raison };
  }
  return { etat: "valide", memeNavigateur: lireTemoinLien(v)?.empreinte === empreinte, courriel: masquerCourriel(courriel) };
}

export type LienOuvert = { etat: "entre"; chemin: string; finir: () => Promise<void> } | { etat: "mort"; raison: "jeton_expire" | "jeton_utilise" | "compte_ferme" | "deja_un_compte" } | { etat: "entretien" } | Bloque;

/** Ce lien ouvre-t-il le compte d'un membre de l'équipe ? Pendant l'entretien, lui seul entre. */
async function lienDeLEquipe(empreinte: string): Promise<boolean> {
  const courriel = z.object({ email: z.string() }).safeParse(JSON.parse((await lireNote(`magic-link:${empreinte}`)) ?? "null")).data?.email;
  if (!courriel) return false;
  const [u] = await baseAuth().select({ id: t.users.id }).from(t.users).where(eq(t.users.email, courriel)).limit(1);
  return u ? estDeLEquipe(u.id) : false;
}
export const estDeLEquipe = (userId: string): Promise<boolean> =>
  avecAdulte({ userId, espace: "famille" }, async (tx) => (await tx.select({ id: t.staffRoles.id }).from(t.staffRoles).where(and(eq(t.staffRoles.userId, userId), isNull(t.staffRoles.revokedAt))).limit(1)).length > 0);

/** Consomme le lien et ouvre la session. Deux demandes en même temps : la base n'en laisse passer qu'une. */
export async function ouvrirLien(v: Visite, jeton: string): Promise<LienOuvert> {
  const lu = await examinerLien(v, jeton);
  if (lu.etat !== "valide") return lu;
  const empreinte = empreinteJeton(jeton);
  // Le lien reste bon : la personne le rouvre après l'entretien, s'il n'a pas expiré.
  if ((await enEntretien()) && !(await lienDeLEquipe(empreinte))) return { etat: "entretien" };
  const suite = suiteLien.safeParse(JSON.parse((await lireNote(`lien-suite:${empreinte}`)) ?? "{}")).data;
  // La trace part avant la consommation : le perdant d'une course lit « déjà utilisé », pas « expiré ».
  await noter(`lien-utilise:${empreinte}`, "1", 24 * 3600);
  const ouverte = await consommer(v, jeton);
  if (!ouverte.ok) {
    const raison = ouverte.code.startsWith("compte_") ? "compte_ferme" : ouverte.code === "deja_un_compte" ? "deja_un_compte" : "jeton_utilise";
    await journaliser({ raison: raison === "compte_ferme" ? "compte_suspendu" : "jeton_utilise", espace: "public", courriel: lireTemoinLien(v)?.courriel, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "mort", raison };
  }
  await baseAuth().delete(t.verifications).where(eq(t.verifications.identifier, `lien-suite:${empreinte}`));
  v.effacer("lien");
  v.effacer("pause");
  return finirConnexion(v, { espaces: suite?.espaces ?? [], voulu: suite?.voulu ?? null, suite: suite?.suite ?? null, nom: suite?.nom });
}

export async function consommer(v: Visite, jeton: string): Promise<{ ok: true } | { ok: false; code: string }> {
  try {
    const { headers } = await auth().api.magicLinkVerify({ query: { token: jeton }, headers: v.entetes, returnHeaders: true });
    v.appliquer(headers);
    return { ok: true };
  } catch (e) {
    const code = codeErreur(e);
    if (!code) throw e;
    return { ok: false, code };
  }
}

/** Ajoute des espaces choisis par la personne. Un espace n'ouvre aucune donnée par lui-même. */
export async function ajouterEspaces(userId: string, espaces: readonly ("enseignant" | "famille")[], nom?: string): Promise<void> {
  const ajout = espaces.length ? sql`(select coalesce(array_agg(distinct x), '{}') from unnest(${t.users.spaces} || array[${sql.join(espaces.map((e) => sql`${e}`), sql`, `)}]::text[]) x)` : sql`${t.users.spaces}`;
  await baseAuth()
    .update(t.users)
    .set({ spaces: ajout, ...(nom ? { name: nom } : {}) })
    .where(eq(t.users.id, userId));
}

/** Une seule porte de sortie pour le lien, Google, Microsoft et l'invitation : espaces, journal, appareil, destination. */
export async function finirConnexion(v: Visite, s: { espaces: readonly ("enseignant" | "famille")[]; voulu: Espace | null; suite: string | null; nom?: string }): Promise<Extract<LienOuvert, { etat: "entre" }>> {
  let lue = await lireAdulte(v);
  if (lue.etat !== "ouverte") throw new Error("Session absente après la connexion");
  const { userId } = lue.adulte;
  if (s.espaces.length || (s.nom && !lue.adulte.nom)) {
    await ajouterEspaces(userId, s.espaces, lue.adulte.nom ? undefined : s.nom);
    lue = await lireAdulte(v);
    if (lue.etat !== "ouverte") throw new Error("Session absente après la connexion");
  }
  const a = lue.adulte;
  const espace: EspaceJournal = a.roles.length ? "admin" : (s.voulu ?? a.espaces[0] ?? "public");
  const finir = await apresConnexion(v, a, espace);
  return { etat: "entre", chemin: destination({ espaces: a.espaces, roles: a.roles, double: a.mfaLe !== null }, s.voulu, s.suite), finir };
}

/** Une personne dont l'adresse est prouvée autrement (jeton d'invitation ou d'accord reçu par courriel) entre sans second courriel. Compte neuf seulement. */
export async function entrerParPreuve(v: Visite, p: { courriel: string; nom: string; espaces: readonly ("enseignant" | "famille")[]; voulu: Espace | null; suite: string | null }): Promise<LienOuvert | { etat: "compte_existant" }> {
  const [compte] = await baseAuth().select({ etat: t.users.status }).from(t.users).where(eq(t.users.email, p.courriel)).limit(1);
  // Un jeton d'invitation vit des semaines : il ne doit pas ouvrir un compte déjà actif.
  if (compte && compte.etat !== "invite") return { etat: "compte_existant" };
  const ouverte = await consommer(v, await creerLien(p.courriel, p.nom, v.entetes));
  if (!ouverte.ok) return { etat: "mort", raison: ouverte.code === "deja_un_compte" ? "deja_un_compte" : "compte_ferme" };
  return finirConnexion(v, p);
}

