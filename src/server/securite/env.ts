import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

// Variables du serveur, examinées au démarrage (`src/instrumentation.ts`), jamais pendant `pnpm build`.
// Un message d'erreur nomme la variable, jamais sa valeur.

type Env = Readonly<Record<string, string | undefined>>;
const HOTES_LOCAUX = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Vrai sur un ordinateur de développement ou de test, jamais en ligne. Ouvre les doubles : courriels écrits dans un dossier, secrets tirés au hasard.
 * Trois verrous : aucune plateforme Vercel, une adresse locale, et `BASE_LOCALE=1` quand le serveur tourne en mode production.
 */
export function modeLocal(env: Env = process.env): boolean {
  if (env.VERCEL || env.VERCEL_ENV) return false;
  if (env.NODE_ENV === "production" && env.BASE_LOCALE !== "1") return false;
  const url = env.APP_URL;
  return !url || (URL.canParse(url) && HOTES_LOCAUX.includes(new URL(url).hostname));
}

const secret = z.string().min(32, "32 caractères au moins");
const vide = (v: unknown) => (v === "" ? undefined : v);
const facultatif = z.preprocess(vide, z.string().min(8).optional());

/** Stripe : la clé du serveur, la clé publique, le secret des messages et les quatre prix. Tout ou rien (`controlerStripe`). */
const forme = (modele: RegExp) => z.preprocess(vide, z.string().regex(modele, "forme inattendue").optional());
const stripe = {
  STRIPE_SECRET_KEY: forme(/^(?:sk|rk)_(?:test|live)_\w{8,}$/),
  STRIPE_PUBLISHABLE_KEY: forme(/^pk_(?:test|live)_\w{8,}$/),
  STRIPE_WEBHOOK_SECRET: forme(/^whsec_.{8,}$/),
  STRIPE_PRIX_FAMILLE_MOIS: forme(/^price_\w+$/),
  STRIPE_PRIX_FAMILLE_AN: forme(/^price_\w+$/),
  STRIPE_PRIX_PRO_MOIS: forme(/^price_\w+$/),
  STRIPE_PRIX_PRO_AN: forme(/^price_\w+$/),
  /** Le vendeur écrit sur un reçu. Sans lui, aucun vrai paiement. */
  VENDEUR_NOM: z.preprocess(vide, z.string().max(200).optional()),
  VENDEUR_ADRESSE: z.preprocess(vide, z.string().max(300).optional()),
  VENDEUR_TPS: z.preprocess(vide, z.string().max(40).optional()),
  VENDEUR_TVQ: z.preprocess(vide, z.string().max(40).optional()),
};
const NOMS_STRIPE = Object.keys(stripe).filter((n) => n.startsWith("STRIPE_"));
const NOMS_VENDEUR = Object.keys(stripe).filter((n) => n.startsWith("VENDEUR_"));

const champs = {
  APP_URL: z.url({ protocol: /^https?$/ }).transform((u) => new URL(u).origin),
  AUTH_SECRET: z.preprocess(vide, secret.optional()),
  HMAC_SECRET: z.preprocess(vide, secret.optional()),
  GOOGLE_CLIENT_ID: facultatif,
  GOOGLE_CLIENT_SECRET: facultatif,
  MICROSOFT_CLIENT_ID: facultatif,
  MICROSOFT_CLIENT_SECRET: facultatif,
  RESEND_API_KEY: facultatif,
  EMAIL_FROM: facultatif,
  CRON_SECRET: z.preprocess(vide, secret.optional()),
  ...stripe,
};
const schema = z.object(champs);
export type Reglages = z.infer<typeof schema>;

/** Ce qui se ferme quand un réglage manque. Le reste du site continue. */
export type Effet = "adresse" | "connexion" | "courriels" | "taches" | "paiement" | "google" | "microsoft" | "essai";
/** Un réglage absent ou inutilisable. Jamais sa valeur. */
export interface Souci {
  nom: string;
  effet: Effet;
  probleme: string;
}
const EFFETS: Partial<Record<string, Effet>> = { APP_URL: "adresse", AUTH_SECRET: "connexion", HMAC_SECRET: "connexion", RESEND_API_KEY: "courriels", EMAIL_FROM: "courriels", CRON_SECRET: "taches", GOOGLE_CLIENT_ID: "google", GOOGLE_CLIENT_SECRET: "google", MICROSOFT_CLIENT_ID: "microsoft", MICROSOFT_CLIENT_SECRET: "microsoft" };

/** Secrets locaux : tirés au hasard une fois, dans `.pgdata/`, hors Git. */
function secretsLocaux(): { AUTH_SECRET: string; HMAC_SECRET: string } {
  const dossier = join(/*turbopackIgnore: true*/ process.cwd(), ".pgdata");
  const fichier = join(dossier, "secrets.json");
  const forme = z.object({ AUTH_SECRET: secret, HMAC_SECRET: secret });
  if (!existsSync(fichier)) {
    mkdirSync(dossier, { recursive: true });
    const tires = { AUTH_SECRET: randomBytes(32).toString("base64url"), HMAC_SECRET: randomBytes(32).toString("base64url") };
    try {
      writeFileSync(fichier, JSON.stringify(tires), { mode: 0o600, flag: "wx" });
    } catch {
      // Un autre processus vient de l'écrire : on lit le sien.
    }
  }
  return forme.parse(JSON.parse(readFileSync(fichier, "utf8")));
}

/** Ce qui met des personnes en danger arrête le serveur. Un réglage qui manque, non : voir `examiner`. */
function dangers(env: Env, local: boolean): string[] {
  const l: string[] = [];
  if (!local && env.BASE_LOCALE === "1") l.push("BASE_LOCALE : interdit en ligne");
  // Une vraie clé hors production, même rangée sous un autre nom : un essai débiterait une vraie carte.
  if (env.VERCEL_ENV !== "production") for (const [nom, valeur] of Object.entries(env)) if (valeur && /^(?:sk|rk|pk)_live_/.test(valeur)) l.push(`${nom} : une vraie clé de Stripe est interdite hors production`);
  for (const nom of Object.keys(env)) if (/^NEXT_PUBLIC_.*(SECRET|TOKEN|PASSWORD|PRIVATE)/.test(nom)) l.push(`${nom} : un secret ne va jamais dans NEXT_PUBLIC_`);
  return l;
}

/** L'adresse donnée par Vercel lui-même, jamais par l'en-tête d'un visiteur. */
function adresseVercel(env: Env): string | undefined {
  const hote = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL : env.VERCEL_BRANCH_URL || env.VERCEL_URL;
  return env.VERCEL && hote && /^[\w.-]+$/.test(hote) ? `https://${hote}` : undefined;
}

/**
 * Lit les réglages. Une clé absente ou fausse ferme sa fonction et devient un `Souci`, montré dans l'administration et dans les journaux.
 * Elle n'est jamais remplacée par une valeur devinable : sans secret, personne n'entre.
 */
export function examiner(env: Env): { reglages: Reglages; soucis: Souci[] } {
  const local = modeLocal(env);
  const danger = dangers(env, local);
  if (danger.length) throw new Error(`Configuration refusée. ${danger.join(" ; ")}`);
  const source: Record<string, string | undefined> = local
    ? { ...env, APP_URL: env.APP_URL || `http://localhost:${env.PORT || 3000}`, ...(env.AUTH_SECRET && env.HMAC_SECRET ? {} : secretsLocaux()) }
    : { ...env };
  const soucis: Souci[] = [];
  const signaler = (nom: string, probleme: string) => {
    if (!soucis.some((x) => x.nom === nom)) soucis.push({ nom, effet: EFFETS[nom] ?? "paiement", probleme });
  };
  /** Le réglage est signalé, et l'application fait comme s'il n'existait pas. */
  const fermer = (nom: string, probleme: string) => {
    signaler(nom, probleme);
    delete source[nom];
  };

  if (!local) {
    if (!source.APP_URL || !URL.canParse(source.APP_URL) || !source.APP_URL.startsWith("https://")) {
      signaler("APP_URL", source.APP_URL ? "doit commencer par https://" : "manque");
      source.APP_URL = adresseVercel(env);
      if (!source.APP_URL) throw new Error("Configuration refusée. APP_URL : manque, et Vercel n'a donné aucune adresse");
    }
    for (const nom of ["AUTH_SECRET", "HMAC_SECRET", "RESEND_API_KEY", "EMAIL_FROM", "CRON_SECRET"]) if (!source[nom]) signaler(nom, "manque");
    for (const nom of ["DATABASE_URL", "DATABASE_URL_AUTH"]) if (!env[nom]) soucis.push({ nom, effet: "connexion", probleme: "manque" });
    if (env.VERCEL_ENV === "production") {
      // Déjà sans effet en production (`src/ref/active.ts`, `src/server/horloge.ts`) : à retirer quand même.
      if (env.FIDELITE === "1") soucis.push({ nom: "FIDELITE", effet: "essai", probleme: "sans effet en production, à retirer" });
      if (env.DATE_DEMO) soucis.push({ nom: "DATE_DEMO", effet: "essai", probleme: "sans effet en production, à retirer" });
    }
  }
  for (const [nom, forme] of Object.entries(champs)) {
    const lu = forme.safeParse(source[nom]);
    if (!lu.success) fermer(nom, lu.error.issues[0]?.message ?? "forme inattendue");
  }
  if (source.AUTH_SECRET && source.AUTH_SECRET === source.HMAC_SECRET) fermer("HMAC_SECRET", "doit être différent de AUTH_SECRET");

  // Un fournisseur ou Stripe à moitié réglé reste fermé.
  for (const groupe of [["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"]]) {
    if (groupe.every((n) => source[n])) continue;
    if (!local || groupe.some((n) => source[n])) for (const n of groupe) if (!source[n]) signaler(n, "manque");
    for (const n of groupe) delete source[n];
  }
  const production = env.VERCEL_ENV === "production";
  // Avec une clé d'essai en production, une carte d'essai ouvrirait un vrai compte.
  if (production) for (const n of NOMS_STRIPE) if (/^(?:sk|rk|pk)_test_/.test(source[n] ?? "")) fermer(n, "une clé d'essai de Stripe est interdite en production");
  const attendus = production ? [...NOMS_STRIPE, ...NOMS_VENDEUR] : NOMS_STRIPE;
  const absents = attendus.filter((n) => !source[n]);
  if (absents.length) {
    if (!local || NOMS_STRIPE.some((n) => source[n])) for (const n of absents) signaler(n, "manque");
    for (const n of NOMS_STRIPE) delete source[n];
  }
  return { reglages: schema.parse(source), soucis };
}
export const lireReglages = (env: Env): Reglages => examiner(env).reglages;

let lus: ReturnType<typeof examiner> | undefined;
const lire = () => (lus ??= examiner(process.env));
export const reglages = (): Reglages => lire().reglages;
export const soucisDeReglages = (): readonly Souci[] => lire().soucis;
/** Un secret obligatoire. Absent, l'opération s'arrête : aucune valeur de rechange. */
export function secretServeur(nom: "AUTH_SECRET" | "HMAC_SECRET"): string {
  const v = reglages()[nom];
  if (!v) throw new Error(`Réglage absent : ${nom}`);
  return v;
}
/** Peut-on ouvrir une session ? Il faut les deux secrets et les deux adresses de la base. */
export const connexionPrete = (): boolean => !soucisDeReglages().some((s) => s.effet === "connexion");
