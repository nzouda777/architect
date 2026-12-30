import "server-only";
import { sql } from "drizzle-orm";
import { cache } from "react";
import { baseAuth, type EspaceAdulte } from "@/server/db";
import { empreinteJeton, estJeton } from "@/server/securite/empreintes";
import { auth } from "./auth";
import { visiteCourante, type Visite } from "./visite";

export type RoleEquipe = "administration" | "relecture" | "support" | "finance";

export interface Adulte {
  userId: string;
  nom: string;
  courriel: string;
  sessionId: string;
  /** Jeton de session. Ne sort jamais du serveur. */
  jeton: string;
  espaces: EspaceAdulte[];
  roles: RoleEquipe[];
  /** Double vérification réussie dans cette session. */
  mfaLe: Date | null;
  doubleActive: boolean;
}
export interface Eleve {
  eleveId: string;
  expire: Date;
}
export type EtatSession = { etat: "ouverte"; adulte: Adulte } | { etat: "aucune" | "fermee" };

/** Lit la session d'un adulte. Durée, inactivité, suspension et rôles sont contrôlés par la base, à son heure. */
export async function lireAdulte(v: Visite): Promise<EtatSession> {
  if (!v.lire("adulte")) return { etat: "aucune" };
  const s = await auth().api.getSession({ headers: v.entetes, query: { disableRefresh: true } });
  if (!s) return { etat: "fermee" };
  const r = await baseAuth().execute<{ etat: string; roles: RoleEquipe[]; espaces: EspaceAdulte[]; mfa_le: string | Date | null }>(sql`select * from connexion.session_adulte(${s.session.id}::uuid)`);
  const l = r.rows[0];
  if (!l || l.etat !== "ouverte") return { etat: "fermee" };
  return {
    etat: "ouverte",
    adulte: {
      userId: s.user.id,
      nom: s.user.name,
      courriel: s.user.email,
      sessionId: s.session.id,
      jeton: s.session.token,
      espaces: l.espaces,
      roles: l.roles,
      mfaLe: l.mfa_le ? new Date(l.mfa_le) : null,
      doubleActive: Boolean(s.user.twoFactorEnabled),
    },
  };
}

export async function lireEleve(v: Visite): Promise<Eleve | null> {
  const jeton = v.lire("eleve");
  if (!jeton || !estJeton(jeton)) return null;
  const r = await baseAuth().execute<{ eleve: string; expire: string | Date }>(sql`select * from connexion.session_eleve(${empreinteJeton(jeton)})`);
  const l = r.rows[0];
  return l ? { eleveId: l.eleve, expire: new Date(l.expire) } : null;
}

/** Une seule lecture par requête. */
export const adulteCourant = cache(async (): Promise<EtatSession> => lireAdulte(await visiteCourante()));
export const eleveCourant = cache(async (): Promise<Eleve | null> => lireEleve(await visiteCourante()));

/** Une opération grave (remboursement, droit, suppression) demande un code entré depuis moins de dix minutes. */
export const CONFIRMATION_MS = 10 * 60_000;
export const confirmationRecente = (a: Pick<Adulte, "mfaLe">): boolean => a.mfaLe !== null && Date.now() - a.mfaLe.getTime() < CONFIRMATION_MS;
