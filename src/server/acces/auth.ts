import "server-only";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthEndpoint, isAPIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { magicLink, twoFactor } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { baseAuth, t } from "@/server/db";
import { resumerAppareil } from "@/server/securite/appareil";
import { verifierCourriel } from "@/server/securite/courriel";
import { estArrete } from "@/server/securite/drapeaux";
import { nouveauJeton } from "@/server/securite/empreintes";
import { reglages, secretServeur } from "@/server/securite/env";
import { lireReseau } from "@/server/securite/reseau";

/**
 * Nouveau jeton de session, même personne. Sert après la double vérification : un jeton volé avant ne vaut rien après.
 * `serverOnly` : aucune adresse web ne mène ici.
 */
const rotation = () =>
  ({
    id: "architect-rotation",
    endpoints: {
      tournerSession: createAuthEndpoint.serverOnly({ method: "POST", body: z.object({ jeton: z.string(), verifiee: z.boolean() }) }, async (ctx) => {
        const actuelle = await ctx.context.internalAdapter.findSession(ctx.body.jeton);
        if (!actuelle) throw new APIError("UNAUTHORIZED");
        const { session, user } = actuelle;
        const neuve = await ctx.context.internalAdapter.createSession(user.id, false, { createdAt: session.createdAt, ...(ctx.body.verifiee ? { mfaAt: new Date() } : {}) });
        await ctx.context.internalAdapter.deleteSession(session.token);
        await setSessionCookie(ctx, { session: neuve, user });
        return ctx.json({ fait: true });
      }),
    },
  }) satisfies BetterAuthPlugin;

function creer() {
  const r = reglages();
  const fournisseurs = {
    ...(r.GOOGLE_CLIENT_ID && r.GOOGLE_CLIENT_SECRET ? { google: { clientId: r.GOOGLE_CLIENT_ID, clientSecret: r.GOOGLE_CLIENT_SECRET, prompt: "select_account" as const, disableDefaultScope: true, scope: ["openid", "email", "profile"] } } : {}),
    ...(r.MICROSOFT_CLIENT_ID && r.MICROSOFT_CLIENT_SECRET ? { microsoft: { clientId: r.MICROSOFT_CLIENT_ID, clientSecret: r.MICROSOFT_CLIENT_SECRET, tenantId: "common", prompt: "select_account" as const, disableProfilePhoto: true, disableDefaultScope: true, scope: ["openid", "email", "profile"] } } : {}),
  };
  return betterAuth({
    appName: "Architect",
    baseURL: r.APP_URL,
    basePath: "/api/auth",
    secret: secretServeur("AUTH_SECRET"),
    trustedOrigins: [r.APP_URL],
    telemetry: { enabled: false },
    // Ses messages peuvent contenir une adresse ou un courriel : on n'écrit que leur niveau.
    logger: { level: "error", log: (niveau) => console.error(`Better Auth : ${niveau}`) },
    onAPIError: { errorURL: `${r.APP_URL}/connexion/suite` },
    database: drizzleAdapter(baseAuth(), {
      provider: "pg",
      schema: { user: t.users, session: t.sessions, account: t.accounts, verification: t.verifications, twoFactor: t.twoFactor, rateLimit: t.authRateLimits },
    }),
    advanced: {
      database: { generateId: "uuid" },
      // `__Host-` pour tous ses témoins. `useSecureCookies: false` évite seulement le second préfixe `__Secure-`.
      cookiePrefix: "__Host-architect",
      useSecureCookies: false,
      defaultCookieAttributes: { secure: true, httpOnly: true, sameSite: "lax", path: "/" },
      // Aucune adresse réseau en clair dans la base. L'en-tête sert seulement à sa propre limite.
      ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"], ipv6Subnet: 64 },
    },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
    session: {
      expiresIn: 30 * 86_400,
      disableSessionRefresh: true,
      additionalFields: {
        deviceLabel: { type: "string", required: false, input: false },
        region: { type: "string", required: false, input: false },
        lastActiveAt: { type: "date", required: false, input: false },
        mfaAt: { type: "date", required: false, input: false },
      },
    },
    user: {
      additionalFields: {
        emailCanonical: { type: "string", required: false, input: false },
        status: { type: "string", required: false, input: false },
      },
    },
    emailAndPassword: { enabled: false },
    account: { encryptOAuthTokens: true, updateAccountOnSignIn: false, accountLinking: { disableImplicitLinking: true } },
    socialProviders: fournisseurs,
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            // Google et Microsoft créent un compte au retour : l'arrêt rapide des inscriptions vaut aussi ici.
            if (ctx?.path?.startsWith("/callback") && (await estArrete("inscription"))) throw new APIError("FORBIDDEN", { code: "inscription_arretee", message: "inscription_arretee" });
            if (!user.emailVerified) throw new APIError("FORBIDDEN", { code: "courriel_non_verifie", message: "courriel_non_verifie" });
            const v = await verifierCourriel(user.email);
            if (!v.accepte) throw new APIError("FORBIDDEN", { code: `courriel_${v.raison}`, message: "courriel_refuse" });
            const [double] = await baseAuth().select({ id: t.users.id }).from(t.users).where(eq(t.users.emailCanonical, v.canonique)).limit(1);
            if (double) throw new APIError("FORBIDDEN", { code: "deja_un_compte", message: "deja_un_compte" });
            return { data: { ...user, email: v.courriel, emailCanonical: v.canonique, image: null, name: (user.name || "").slice(0, 120) } };
          },
        },
      },
      // Un compte Google ou Microsoft ne garde aucun jeton d'accès : on ne lit rien chez eux.
      account: { create: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null } }) } },
      session: {
        create: {
          before: async (session, ctx) => {
            const [u] = await baseAuth().select({ etat: t.users.status }).from(t.users).where(eq(t.users.id, session.userId)).limit(1);
            if (!u || u.etat === "suspendu" || u.etat === "ferme") throw new APIError("FORBIDDEN", { code: `compte_${u?.etat ?? "absent"}`, message: "compte_ferme" });
            // Une personne invitée qui prouve son courriel devient active.
            if (u.etat === "invite") await baseAuth().update(t.users).set({ status: "actif" }).where(eq(t.users.id, session.userId));
            const h = ctx?.headers ?? new Headers();
            const reseau = lireReseau(h);
            return { data: { ...session, ipAddress: null, userAgent: null, deviceLabel: resumerAppareil(h.get("user-agent")), region: reseau.ville ?? reseau.region, lastActiveAt: new Date() } };
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 15 * 60,
        storeToken: "hashed",
        generateToken: nouveauJeton,
        sendMagicLink: async ({ token, metadata }) => {
          const envoi = metadata?.envoi;
          if (typeof envoi === "string") enAttente.set(envoi, token);
        },
      }),
      twoFactor({ issuer: "Architect", allowPasswordless: true, backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: "encrypted" } }),
      rotation(),
    ],
  });
}

// Better Auth ne rend pas le jeton à l'appelant : il passe ici, le temps d'un appel, sous un numéro au hasard.
const enAttente = new Map<string, string>();
/** Crée un lien et rend son jeton au serveur seul, qui l'envoie lui-même par courriel. */
export async function creerLien(courriel: string, nom: string | undefined, entetes: Headers): Promise<string> {
  const envoi = nouveauJeton();
  try {
    await auth().api.signInMagicLink({ body: { email: courriel, ...(nom ? { name: nom } : {}), callbackURL: "/", metadata: { envoi } }, headers: entetes });
    const jeton = enAttente.get(envoi);
    if (!jeton) throw new Error("Lien non créé");
    return jeton;
  } finally {
    enAttente.delete(envoi);
  }
}

type Auth = ReturnType<typeof creer>;
let instance: Auth | undefined;
export const auth = (): Auth => (instance ??= creer());

export const fournisseursOuverts = () => {
  const r = reglages();
  return { google: Boolean(r.GOOGLE_CLIENT_ID), microsoft: Boolean(r.MICROSOFT_CLIENT_ID) };
};

/** Le code d'erreur d'une réponse ou d'une redirection de Better Auth. */
export function codeErreur(e: unknown): string {
  // Ses redirections sont une autre classe d'erreur : `instanceof APIError` les manquerait.
  if (!isAPIError(e)) return "";
  const lieu = new Headers(e.headers as HeadersInit | undefined).get("location");
  if (lieu && URL.canParse(lieu, "http://x")) return new URL(lieu, "http://x").searchParams.get("error") ?? "";
  return String(e.body?.code ?? "");
}
