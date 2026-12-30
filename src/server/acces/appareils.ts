import "server-only";
import { and, desc, eq, gt, isNull, ne, or, sql } from "drizzle-orm";
import { baseAuth, t, type Tx } from "@/server/db";
import { journaliser, type EspaceJournal } from "@/server/securite/journal";
import { auth } from "./auth";
import { adressePage, ecrire } from "./courriels";
import type { Adulte } from "./identite";
import { navigateur, type Visite } from "./visite";

/** Après une connexion : journal, puis courriel si ce navigateur est nouveau pour un compte qui en connaît déjà un. */
export async function apresConnexion(v: Visite, a: Adulte, espace: EspaceJournal): Promise<() => Promise<void>> {
  const appareil = navigateur(v);
  const base = baseAuth();
  const connus = await base.select({ empreinte: t.knownDevices.deviceHash }).from(t.knownDevices).where(eq(t.knownDevices.userId, a.userId)).limit(200);
  await base.insert(t.knownDevices).values({ userId: a.userId, deviceHash: appareil }).onConflictDoUpdate({ target: [t.knownDevices.userId, t.knownDevices.deviceHash], set: { lastSeenAt: sql`now()` } });
  const nouveau = connus.length > 0 && !connus.some((c) => c.empreinte === appareil);
  const essai = { raison: "reussi", espace, userId: a.userId, courriel: a.courriel, reseau: v.reseau, appareil: v.appareil, requete: v.requete } as const;
  return async () => {
    await journaliser(essai);
    const lieu = v.reseau.ville ?? v.reseau.region;
    if (nouveau) await ecrire("nouvelAppareil", a.courriel, { appareil: v.appareil, lieu: lieu ? `, ${lieu}` : "", adresse: adressePage(`/${a.espaces[0] ?? "enseignant"}/compte/appareils`) });
  };
}

const JOURS_AFFICHES = 90;
/** Ce que montre CptAppareils : les sessions ouvertes et les derniers essais de cette personne, d'elle seule. */
export async function lireAppareils(tx: Tx, a: Adulte) {
  const limiteRepos = a.roles.length ? sql`interval '30 minutes'` : sql`interval '7 days'`;
  const sessions = await tx
    .select({ id: t.sessions.id, appareil: t.sessions.deviceLabel, lieu: t.sessions.region, vueLe: t.sessions.lastActiveAt })
    .from(t.sessions)
    .where(and(eq(t.sessions.userId, a.userId), gt(t.sessions.expiresAt, sql`now()`), gt(t.sessions.lastActiveAt, sql`now() - ${limiteRepos}`)))
    .orderBy(desc(t.sessions.lastActiveAt));
  const essais = await tx
    .select({ id: t.authEvents.id, le: t.authEvents.createdAt, raison: t.authEvents.reason, resultat: t.authEvents.outcome, appareil: t.authEvents.deviceLabel, ville: t.authEvents.city, region: t.authEvents.region })
    .from(t.authEvents)
    .where(and(eq(t.authEvents.userId, a.userId), or(ne(t.authEvents.outcome, "info"), isNull(t.authEvents.outcome)), gt(t.authEvents.createdAt, sql`now() - make_interval(days => ${JOURS_AFFICHES})`)))
    .orderBy(desc(t.authEvents.createdAt))
    .limit(10);
  return {
    sessions: sessions.map((s) => ({ ...s, ici: s.id === a.sessionId })).sort((x, y) => Number(y.ici) - Number(x.ici)),
    essais: essais.map((e) => ({ id: e.id, le: e.le, raison: e.raison, resultat: e.resultat, appareil: e.appareil, lieu: e.ville ?? e.region })),
  };
}

/** Ferme une session de la personne. Une autre personne : aucune ligne, donc `false`. */
export async function fermerSession(tx: Tx, a: Adulte, sessionId: string): Promise<boolean> {
  return (await tx.delete(t.sessions).where(and(eq(t.sessions.id, sessionId), eq(t.sessions.userId, a.userId))).returning({ id: t.sessions.id })).length > 0;
}

export async function fermerAutres(tx: Tx, a: Adulte): Promise<number> {
  const n = (await tx.delete(t.sessions).where(and(eq(t.sessions.userId, a.userId), ne(t.sessions.id, a.sessionId))).returning({ id: t.sessions.id })).length;
  await tx.execute(sql`select app.oublier_appareils_famille()`);
  return n;
}

/** Déconnexion : la ligne disparaît de la base. Un témoin volé avant ne vaut plus rien. */
export async function deconnecter(v: Visite): Promise<void> {
  if (v.lire("adulte")) {
    const { headers } = await auth().api.signOut({ headers: v.entetes, returnHeaders: true });
    v.appliquer(headers);
    v.effacer("adulte");
  }
}
