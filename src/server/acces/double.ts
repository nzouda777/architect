import "server-only";
import { and, eq } from "drizzle-orm";
import { baseAuth, t } from "@/server/db";
import { limiter, oublierEssais } from "@/server/securite/limiter";
import { journaliser } from "@/server/securite/journal";
import { auth, codeErreur } from "./auth";
import { apresConnexion } from "./appareils";
import { ecrire } from "./courriels";
import { lireAdulte, type Adulte } from "./identite";
import { refuserEssai, type Bloque } from "./liens";
import type { Visite } from "./visite";

export type Inscription2fa = { adresse: string; secret: string; codes: string[] };

/**
 * Première fois : crée le secret de l'application d'authentification et dix codes de secours, montrés une seule fois.
 * Impossible une fois la double vérification active : `null`.
 */
export async function preparerApplication(v: Visite, a: Adulte): Promise<Inscription2fa | null> {
  if (a.doubleActive) return null;
  try {
    const r = await auth().api.enableTwoFactor({ body: { method: "totp" }, headers: v.entetes });
    if (r.method !== "totp") return null;
    return { adresse: r.totpURI, secret: new URL(r.totpURI).searchParams.get("secret") ?? "", codes: r.backupCodes };
  } catch (e) {
    if (codeErreur(e)) return null;
    throw e;
  }
}

export type ResultatCode = { etat: "ouvert"; finir: () => Promise<void> } | { etat: "faux" } | Bloque;

/**
 * Vérifie un code à six chiffres ou un code de secours, puis change le jeton de session.
 * Better Auth ne compte pas les échecs d'une personne déjà connectée : `limiter` le fait, cinq essais puis quinze minutes.
 */
export async function verifierCode(v: Visite, a: Adulte, code: string, genre: "application" | "secours"): Promise<ResultatCode> {
  const faux = async (): Promise<ResultatCode> => {
    await journaliser({ raison: "2fa_faux", espace: "admin", userId: a.userId, courriel: a.courriel, reseau: v.reseau, appareil: v.appareil, requete: v.requete });
    return { etat: "faux" };
  };
  const limite = await limiter("double.verification", { compte: a.userId });
  if (!limite.autorise) return refuserEssai(v, limite, { espace: "admin", courriel: a.courriel, userId: a.userId });
  try {
    if (genre === "application") {
      const { headers } = await auth().api.verifyTOTP({ body: { code }, headers: v.entetes, returnHeaders: true });
      // Un code vu par-dessus l'épaule ne resert pas pendant sa durée de vie.
      if (!(await limiter("double.code", { compte: a.userId, code })).autorise) return faux();
      v.appliquer(headers);
    } else {
      await auth().api.verifyBackupCode({ body: { code, disableSession: true }, headers: v.entetes });
    }
  } catch (e) {
    if (!codeErreur(e)) throw e;
    return faux();
  }
  const actuelle = await lireAdulte(v);
  if (actuelle.etat !== "ouverte") return { etat: "faux" };
  const { headers } = await auth().api.tournerSession({ body: { jeton: actuelle.adulte.jeton, verifiee: true }, headers: v.entetes, returnHeaders: true });
  v.appliquer(headers);
  await oublierEssais("double.verification", { compte: a.userId });
  v.effacer("pause");
  const finir = await apresConnexion(v, actuelle.adulte, "admin");
  return {
    etat: "ouvert",
    finir: async () => {
      await finir();
      if (genre === "secours") await ecrire("codeSecours", a.courriel, { reste: await codesRestants(v) });
    },
  };
}

async function codesRestants(v: Visite): Promise<number> {
  const s = await lireAdulte(v);
  if (s.etat !== "ouverte") return 0;
  const r = await auth().api.viewBackupCodes({ body: { userId: s.adulte.userId } });
  return r.backupCodes.length;
}

/** L'équipe remet à zéro la double vérification d'un collègue, après avoir vérifié son identité autrement. Toutes ses sessions se ferment. */
export async function reinitialiserDouble(userId: string): Promise<void> {
  await baseAuth().transaction(async (tx) => {
    await tx.delete(t.twoFactor).where(eq(t.twoFactor.userId, userId));
    await tx.delete(t.accounts).where(and(eq(t.accounts.userId, userId), eq(t.accounts.providerId, "credential")));
    await tx.update(t.users).set({ twoFactorEnabled: false }).where(eq(t.users.id, userId));
    await tx.delete(t.sessions).where(eq(t.sessions.userId, userId));
  });
}
