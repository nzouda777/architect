import "server-only";
import { and, desc, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { disposableEmailBlocklistSet } from "disposable-email-domains-js";
import { baseAuth, t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { nettoyerCourriel, REGLES_COURRIEL } from "./courriel";
import type { Raison } from "./journal";
import { compteursDe, type ActionLimitee, type Cles } from "./limiter";

// Ce que l'équipe lit et règle dans AdmSecurite et AdmDomaines. Tout se fait dans la transaction `equipe` : la base contrôle encore le rôle.

export interface Tentative {
  id: string;
  le: Date;
  compte: string | null;
  espace: string;
  lieu: string | null;
  prefixe: string | null;
  raison: Raison;
  sorte: "reussi" | "echec" | "bloque";
}
const e = t.authEvents;
/** Une adresse temporaire est classée avec les blocages, comme dans la maquette. */
const estBloque = or(eq(e.outcome, "bloque"), eq(e.reason, "domaine_refuse"))!;

export async function lireTentatives(tx: Tx, filtre: "toutes" | "echecs" | "bloquees", limite: number, depuis?: Date): Promise<Tentative[]> {
  const debut = depuis ?? new Date(maintenant().getTime() - 86_400_000);
  const f: SQL | undefined = filtre === "echecs" ? and(eq(e.outcome, "echec"), ne(e.reason, "domaine_refuse")) : filtre === "bloquees" ? estBloque : ne(e.outcome, "info");
  const l = await tx
    .select({ id: e.id, le: e.createdAt, masque: e.emailMasked, sujet: e.subjectLabel, espace: e.space, ville: e.city, region: e.region, prefixe: e.networkPrefix, raison: e.reason, resultat: e.outcome })
    .from(e)
    .where(and(f, gt(e.createdAt, debut), lte(e.createdAt, maintenant())))
    .orderBy(desc(e.createdAt), desc(e.id))
    .limit(limite);
  return l.map((x) => ({ id: x.id, le: x.le, compte: x.sujet ?? x.masque, espace: x.espace, lieu: x.ville ?? x.region, prefixe: x.prefixe, raison: x.raison, sorte: x.resultat === "bloque" || x.raison === "domaine_refuse" ? "bloque" : x.resultat === "reussi" ? "reussi" : "echec" }));
}

export async function lireResume(tx: Tx) {
  const debut = new Date(maintenant().getTime() - 86_400_000);
  const [c] = await tx
    .select({
      reussies: sql<number>`count(*) filter (where ${e.outcome} = 'reussi')::int`,
      echecs: sql<number>`count(*) filter (where ${e.outcome} = 'echec')::int`,
      bloques: sql<number>`count(distinct coalesce(${e.userId}::text, ${e.studentId}::text, ${e.emailHmac}, ${e.emailMasked}, ${e.id}::text)) filter (where ${e.outcome} = 'bloque')::int`,
      temporaires: sql<number>`count(*) filter (where ${e.reason} = 'domaine_refuse')::int`,
      total: sql<number>`count(*) filter (where ${e.outcome} <> 'info')::int`,
    })
    .from(e)
    .where(and(gt(e.createdAt, debut), lte(e.createdAt, maintenant())));
  return { reussies: c!.reussies, echecs: c!.echecs, bloques: c!.bloques, temporaires: c!.temporaires, partEchecs: c!.total ? c!.echecs / c!.total : 0 };
}

export async function lireAlertes(tx: Tx) {
  const l = await tx.select({ id: t.securityAlerts.id, genre: t.securityAlerts.kind, prefixe: t.securityAlerts.networkPrefix, details: t.securityAlerts.details }).from(t.securityAlerts).where(eq(t.securityAlerts.status, "ouverte")).orderBy(desc(t.securityAlerts.createdAt)).limit(3);
  return l.map((a) => ({ id: a.id, genre: a.genre, prefixe: a.prefixe, essais: Number(a.details.essais ?? 0), comptes: Number(a.details.comptes ?? 0), minutes: Number(a.details.minutes ?? 0) }));
}
export type AlerteLue = Awaited<ReturnType<typeof lireAlertes>>[number];

export const alerteExiste = async (tx: Tx, id: string) => (await tx.select({ id: t.securityAlerts.id }).from(t.securityAlerts).where(eq(t.securityAlerts.id, id))).length > 0;
export const tentativeExiste = async (tx: Tx, id: string) => (await tx.select({ id: e.id }).from(e).where(and(eq(e.id, id), estBloque))).length > 0;

/** Bloque le réseau d'une alerte 24 h, le déclare école, ou classe l'alerte. Une école connue ne se bloque pas. */
export async function traiterAlerte(tx: Tx, qui: string, id: string, choix: "bloquer" | "ecole" | "classer"): Promise<{ etat: "fait" } | { etat: "ecole_connue" } | { etat: "deja" }> {
  const [a] = await tx.select().from(t.securityAlerts).where(eq(t.securityAlerts.id, id)).for("update");
  if (!a || a.status !== "ouverte") return { etat: "deja" };
  const finir = async (status: "bloquee" | "ecole" | "close") => {
    await tx.update(t.securityAlerts).set({ status, handledBy: qui, handledAt: new Date() }).where(eq(t.securityAlerts.id, id));
    return { etat: "fait" } as const;
  };
  if (choix === "classer") return finir("close");
  if (!a.networkHmac || !a.networkPrefix) return { etat: "deja" };
  if (choix === "ecole") {
    await tx.insert(t.trustedNetworks).values({ networkHmac: a.networkHmac, label: `École, ${a.networkPrefix}`, addedBy: qui }).onConflictDoNothing();
    await tx.update(t.networkBlocks).set({ liftedAt: new Date() }).where(and(eq(t.networkBlocks.networkHmac, a.networkHmac), isNull(t.networkBlocks.liftedAt)));
    return finir("ecole");
  }
  const [connue] = await tx.select({ n: t.trustedNetworks.label }).from(t.trustedNetworks).where(eq(t.trustedNetworks.networkHmac, a.networkHmac));
  if (connue) return { etat: "ecole_connue" };
  // La base refuse tout blocage de plus de 24 heures.
  await tx.insert(t.networkBlocks).values({ networkHmac: a.networkHmac, networkPrefix: a.networkPrefix, reason: "equipe", blockedBy: qui, startsAt: sql`now()`, endsAt: sql`now() + interval '24 hours'` });
  return finir("bloquee");
}

/** Rend ses essais au compte et au réseau d'une ligne bloquée. L'image d'un élève reste à son enseignant. */
export async function debloquer(tx: Tx, id: string): Promise<void> {
  const [l] = await tx.select({ userId: e.userId, reseau: e.networkHmac }).from(e).where(eq(e.id, id));
  if (!l) return;
  const oublier = async <A extends ActionLimitee>(action: A, cles: Cles<A>) => {
    for (const c of compteursDe(action, cles)) await tx.execute(sql`select app.oublier_essais(${c.action}, ${c.cle})`);
  };
  if (l.userId) {
    await oublier("double.verification", { compte: l.userId });
    const [u] = await tx.select({ courriel: t.users.email }).from(t.users).where(eq(t.users.id, l.userId));
    // Chaque appareil connu de la personne a son propre compteur de demandes.
    const connus = await baseAuth().select({ h: t.knownDevices.deviceHash }).from(t.knownDevices).where(eq(t.knownDevices.userId, l.userId));
    if (u) for (const connu of ["", ...connus.map((c) => c.h)]) await oublier("lien.demande", { courriel: u.courriel, connu, reseau: l.reseau ?? "" });
  } else if (l.reseau) await oublier("lien.demande", { courriel: "", connu: "", reseau: l.reseau });
  if (l.reseau) await tx.update(t.networkBlocks).set({ liftedAt: new Date() }).where(and(eq(t.networkBlocks.networkHmac, l.reseau), isNull(t.networkBlocks.liftedAt)));
}

// ---------------------------------------------------------------- Domaines

const JOURS = 30;
export async function lireDomaines(tx: Tx) {
  const compte = await tx
    .select({ domaine: e.emailDomain, n: sql<number>`count(*)::int` })
    .from(e)
    .where(and(eq(e.reason, "domaine_refuse"), isNotNull(e.emailDomain), gt(e.createdAt, new Date(maintenant().getTime() - JOURS * 86_400_000))))
    .groupBy(e.emailDomain)
    .orderBy(desc(sql`count(*)`))
    .limit(50);
  const r = t.emailDomainRules;
  const equipe = await tx.select({ domaine: r.domain, regle: r.rule, par: t.users.name }).from(r).leftJoin(t.users, eq(t.users.id, r.addedBy)).where(eq(r.origin, "equipe")).orderBy(r.domain).limit(500);
  const essais = new Map(compte.map((c) => [c.domaine!, c.n]));
  const refusesEquipe = equipe.filter((x) => x.regle === "refuse");
  const acceptes = equipe.filter((x) => x.regle === "autorise");
  const noms = new Set(equipe.map((x) => x.domaine));
  const refuses = [
    ...compte.filter((c) => !noms.has(c.domaine!)).map((c) => ({ domaine: c.domaine!, origine: "automatique" as const, par: null as string | null, essais: c.n })),
    ...refusesEquipe.map((x) => ({ domaine: x.domaine, origine: "equipe" as const, par: x.par?.split(" ")[0] ?? null, essais: essais.get(x.domaine) ?? 0 })),
  ].sort((a, b) => b.essais - a.essais || a.domaine.localeCompare(b.domaine));
  const ecoles = acceptes.length ? await tx.select({ domaine: t.schoolDomains.domain, ecole: t.schools.name }).from(t.schoolDomains).innerJoin(t.schools, eq(t.schools.id, t.schoolDomains.schoolId)).where(inArray(t.schoolDomains.domain, acceptes.map((a) => a.domaine))) : [];
  const reglages = await tx.select({ cle: t.platformSettings.key, valeur: t.platformSettings.value }).from(t.platformSettings).where(inArray(t.platformSettings.key, [...REGLES_COURRIEL]));
  const actif = (cle: (typeof REGLES_COURRIEL)[number]) => reglages.find((x) => x.cle === cle)?.valeur !== false;
  return {
    refuses,
    acceptes: acceptes.map((a) => ({ domaine: a.domaine, ecole: ecoles.find((x) => x.domaine === a.domaine)?.ecole ?? null, par: a.par?.split(" ")[0] ?? null })),
    regles: { temporaires: actif("courriel.refuser_temporaires"), sansServeur: actif("courriel.refuser_sans_serveur"), etiquettes: actif("courriel.unifier_etiquettes") },
  };
}

/** Un domaine tapé par l'équipe, avec ou sans `@`. `null` : ce n'est pas un domaine. */
export const nettoyerDomaine = (brut: string): string | null => nettoyerCourriel(`x@${brut.trim().replace(/^.*@/, "")}`)?.domaine ?? null;

export async function reglerDomaine(tx: Tx, qui: string, domaine: string, regle: "refuse" | "autorise"): Promise<string | null> {
  const r = t.emailDomainRules;
  const [avant] = await tx.select({ regle: r.rule }).from(r).where(eq(r.domain, domaine));
  const set = { rule: regle, origin: "equipe" as const, addedBy: qui, updatedAt: new Date() };
  await tx.insert(r).values({ domain: domaine, ...set }).onConflictDoUpdate({ target: r.domain, set });
  return avant?.regle ?? null;
}
/** Retire la règle de l'équipe. Un domaine de la liste publique y retourne tout de suite. */
export async function retirerDomaine(tx: Tx, domaine: string): Promise<boolean> {
  const r = t.emailDomainRules;
  const ote = await tx.delete(r).where(and(eq(r.domain, domaine), eq(r.origin, "equipe"))).returning({ d: r.domain });
  if (ote.length && disposableEmailBlocklistSet().has(domaine)) await tx.insert(r).values({ domain: domaine, rule: "refuse", origin: "automatique" });
  return ote.length > 0;
}

export const CLES_REGLES = { temporaires: "courriel.refuser_temporaires", sansServeur: "courriel.refuser_sans_serveur", etiquettes: "courriel.unifier_etiquettes" } as const satisfies Record<string, (typeof REGLES_COURRIEL)[number]>;
export async function reglerCourriel(tx: Tx, qui: string, regle: keyof typeof CLES_REGLES, actif: boolean): Promise<void> {
  const set = { value: actif, updatedBy: qui, updatedAt: new Date() };
  await tx.insert(t.platformSettings).values({ key: CLES_REGLES[regle], ...set }).onConflictDoUpdate({ target: t.platformSettings.key, set });
}
