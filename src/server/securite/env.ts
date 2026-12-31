import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

// Variables du serveur, validées au démarrage (`src/instrumentation.ts`), jamais pendant `pnpm build`.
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

/** Une vraie clé ne sert qu'en production, une clé d'essai jamais : avec elle, une carte d'essai ouvrirait un vrai compte. */
function controlerStripe(env: Env): string[] {
  const manques: string[] = [];
  const presentes = NOMS_STRIPE.filter((n) => env[n]);
  if (presentes.length && presentes.length < NOMS_STRIPE.length) for (const n of NOMS_STRIPE) if (!env[n]) manques.push(`${n} : manque, les réglages de Stripe vont ensemble`);
  const production = env.VERCEL_ENV === "production";
  for (const [nom, valeur] of Object.entries(env)) {
    if (!valeur) continue;
    if (/^(?:sk|rk|pk)_live_/.test(valeur) && !production) manques.push(`${nom} : une vraie clé de Stripe est interdite hors production`);
    if (/^(?:sk|rk|pk)_test_/.test(valeur) && production) manques.push(`${nom} : une clé d'essai de Stripe est interdite en production`);
  }
  if (production && env.STRIPE_SECRET_KEY) for (const n of NOMS_VENDEUR) if (!env[n]) manques.push(`${n} : manque, aucun vrai reçu sans le vendeur`);
  return manques;
}

const schema = z
  .object({
    APP_URL: z.url({ protocol: /^https?$/ }).transform((u) => new URL(u).origin),
    AUTH_SECRET: secret,
    HMAC_SECRET: secret,
    GOOGLE_CLIENT_ID: facultatif,
    GOOGLE_CLIENT_SECRET: facultatif,
    MICROSOFT_CLIENT_ID: facultatif,
    MICROSOFT_CLIENT_SECRET: facultatif,
    RESEND_API_KEY: facultatif,
    EMAIL_FROM: facultatif,
    CRON_SECRET: z.preprocess(vide, secret.optional()),
    ...stripe,
  })
  .refine((v) => v.AUTH_SECRET !== v.HMAC_SECRET, { path: ["HMAC_SECRET"], error: "doit être différent de AUTH_SECRET" })
  .refine((v) => !v.GOOGLE_CLIENT_ID === !v.GOOGLE_CLIENT_SECRET, { path: ["GOOGLE_CLIENT_SECRET"], error: "l'identifiant et le secret vont ensemble" })
  .refine((v) => !v.MICROSOFT_CLIENT_ID === !v.MICROSOFT_CLIENT_SECRET, { path: ["MICROSOFT_CLIENT_SECRET"], error: "l'identifiant et le secret vont ensemble" });
export type Reglages = z.infer<typeof schema>;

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

export function lireReglages(env: Env): Reglages {
  const local = modeLocal(env);
  const source = local
    ? { ...env, APP_URL: env.APP_URL || `http://localhost:${env.PORT || 3000}`, ...(env.AUTH_SECRET && env.HMAC_SECRET ? {} : secretsLocaux()) }
    : env;
  const lu = schema.safeParse(source);
  const manques = lu.success ? [] : lu.error.issues.map((i) => `${i.path.join(".")} : ${i.code === "invalid_type" ? "manque" : i.message}`);
  manques.push(...controlerStripe(env));
  if (!local) {
    if (lu.success && !lu.data.APP_URL.startsWith("https://")) manques.push("APP_URL : https obligatoire en ligne");
    if (env.BASE_LOCALE === "1") manques.push("BASE_LOCALE : interdit en ligne");
    for (const nom of ["RESEND_API_KEY", "EMAIL_FROM", "DATABASE_URL", "DATABASE_URL_AUTH"]) if (!env[nom]) manques.push(`${nom} : manque`);
    if (env.VERCEL_ENV === "production") {
      if (!env.CRON_SECRET) manques.push("CRON_SECRET : manque");
      if (env.FIDELITE === "1") manques.push("FIDELITE : interdit en production");
      if (env.DATE_DEMO) manques.push("DATE_DEMO : interdit en production");
    }
  }
  for (const nom of Object.keys(env)) if (/^NEXT_PUBLIC_.*(SECRET|TOKEN|PASSWORD|PRIVATE)/.test(nom)) manques.push(`${nom} : un secret ne va jamais dans NEXT_PUBLIC_`);
  if (!lu.success || manques.length) throw new Error(`Configuration refusée. ${manques.join(" ; ")}`);
  return lu.data;
}

let lus: Reglages | undefined;
export const reglages = (): Reglages => (lus ??= lireReglages(process.env));
