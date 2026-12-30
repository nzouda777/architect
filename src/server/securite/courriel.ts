import "server-only";
import { Resolver } from "node:dns/promises";
import { domainToASCII } from "node:url";
import { disposableEmailBlocklistSet } from "disposable-email-domains-js";
import { and, eq, inArray, sql } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { modeLocal } from "./env";

// `verifierCourriel()` : le seul passage d'un courriel dans l'application, à l'inscription comme dans un formulaire public.

export type RefusCourriel = "invalide" | "temporaire" | "sans_serveur";
export type VerdictCourriel =
  | { accepte: true; courriel: string; canonique: string; domaine: string }
  | { accepte: false; raison: RefusCourriel; courriel: string | null; domaine: string | null };

const ETIQUETTE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Minuscules, sans espaces, domaine en punycode, un seul `@`, 254 caractères au plus. */
export function nettoyerCourriel(brut: string): { courriel: string; local: string; domaine: string } | null {
  const texte = brut.trim().normalize("NFKC").toLowerCase();
  // `domainToASCII` efface les retours à la ligne : on refuse avant tout blanc ou caractère de contrôle.
  if (texte.length > 320 || /[\s\p{C}]/u.test(texte)) return null;
  const morceaux = texte.split("@");
  if (morceaux.length !== 2) return null;
  const local = morceaux[0]!;
  const domaine = domainToASCII(morceaux[1]!.replace(/\.$/, ""));
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}$/.test(local) || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  const parties = domaine.split(".");
  if (domaine.length > 253 || parties.length < 2 || !parties.every((p) => ETIQUETTE.test(p)) || /^\d+$/.test(parties.at(-1)!)) return null;
  const courriel = `${local}@${domaine}`;
  return courriel.length > 254 ? null : { courriel, local, domaine };
}

/** Le domaine, puis ses parents : `a.b.mailinator.com`, `b.mailinator.com`, `mailinator.com`. */
export function domaineEtParents(domaine: string): string[] {
  const p = domaine.split(".");
  return p.slice(0, -1).map((_, i) => p.slice(i).join("."));
}

/** Forme unique, pour les doublons seulement. On écrit toujours à l'adresse tapée. */
export function formeCanonique(local: string, domaine: string, unifier = true): string {
  if (!unifier) return `${local}@${domaine}`;
  const d = domaine === "googlemail.com" ? "gmail.com" : domaine;
  const base = local.split("+")[0] || local;
  return `${d === "gmail.com" ? base.replaceAll(".", "") : base}@${d}`;
}

/** « m•••@erables.ca ». La longueur du nom ne se voit pas. */
export function masquerCourriel(courriel: string): string {
  const [local = "", domaine = ""] = courriel.split("@");
  return `${local.slice(0, 1)}•••@${domaine}`;
}

export type ReponseDns = "recoit" | "sans_serveur" | "panne";
const ABSENT = new Set(["ENOTFOUND", "ENODATA", "NOTFOUND", "NODATA"]);
const codeDe = (e: unknown) => (e && typeof e === "object" && "code" in e ? String(e.code) : "");

type Dns = Pick<Resolver, "resolveMx" | "resolve4" | "resolve6">;
/** MX, sinon A ou AAAA. Une panne n'est pas un refus. */
export async function recoitDesCourriels(domaine: string, dns: Dns = new Resolver({ timeout: 1500, tries: 2 })): Promise<ReponseDns> {
  if (modeLocal() && (domaine === "exemple.ca" || domaine.endsWith(".exemple.ca"))) return "recoit"; // Données inventées, ordinateur local.
  try {
    const mx = await dns.resolveMx(domaine);
    // « MX nul » (RFC 7505) : le domaine déclare ne recevoir aucun courriel.
    if (mx.length) return mx.every((m) => m.exchange === "" || m.exchange === ".") ? "sans_serveur" : "recoit";
  } catch (e) {
    if (!ABSENT.has(codeDe(e))) return "panne";
  }
  const [a, b] = await Promise.allSettled([dns.resolve4(domaine), dns.resolve6(domaine)]);
  const listes = [a, b];
  if (listes.some((r) => r.status === "fulfilled" && r.value.length > 0)) return "recoit";
  return listes.every((r) => r.status === "fulfilled" || ABSENT.has(codeDe(r.reason))) ? "sans_serveur" : "panne";
}

export const REGLES_COURRIEL = ["courriel.refuser_temporaires", "courriel.refuser_sans_serveur", "courriel.unifier_etiquettes"] as const;
/** Trace de la dernière mise à jour réussie de la liste. Présente : la base fait foi. Absente : la liste livrée avec le projet sert. */
export const CLE_LISTE = "courriel.liste_temporaire";

/** Ce que la base sait d'un domaine et de ses parents. La règle la plus précise gagne, puis celle de l'équipe. */
async function reglesDe(domaine: string) {
  const noms = domaineEtParents(domaine);
  return avecSysteme("verification d'un courriel", async (tx) => {
    const regles = await tx.select({ domaine: t.emailDomainRules.domain, regle: t.emailDomainRules.rule, origine: t.emailDomainRules.origin }).from(t.emailDomainRules).where(inArray(t.emailDomainRules.domain, noms));
    const [ecole] = await tx
      .select({ n: sql`1` })
      .from(t.schoolDomains)
      .innerJoin(t.schools, and(eq(t.schools.id, t.schoolDomains.schoolId), eq(t.schools.status, "active")))
      .where(inArray(t.schoolDomains.domain, noms))
      .limit(1);
    const reglages = await tx.select({ cle: t.platformSettings.key, valeur: t.platformSettings.value }).from(t.platformSettings).where(inArray(t.platformSettings.key, [...REGLES_COURRIEL, CLE_LISTE]));
    const actif = (cle: string) => reglages.find((r) => r.cle === cle)?.valeur !== false;
    const equipe = regles.filter((r) => r.origine === "equipe").sort((a, b) => b.domaine.length - a.domaine.length)[0];
    const listeEnBase = reglages.some((r) => r.cle === CLE_LISTE);
    const temporaire = regles.some((r) => r.origine === "automatique" && r.regle === "refuse") || (!listeEnBase && noms.some((n) => disposableEmailBlocklistSet().has(n)));
    return {
      autorise: equipe ? equipe.regle === "autorise" : Boolean(ecole),
      temporaire: equipe ? equipe.regle === "refuse" : temporaire,
      parEquipe: equipe?.regle === "refuse",
      refuserTemporaires: actif("courriel.refuser_temporaires"),
      refuserSansServeur: actif("courriel.refuser_sans_serveur"),
      unifier: actif("courriel.unifier_etiquettes"),
    };
  });
}

export async function verifierCourriel(brut: string, options: { dns?: Dns } = {}): Promise<VerdictCourriel> {
  const net = nettoyerCourriel(brut);
  if (!net) return { accepte: false, raison: "invalide", courriel: null, domaine: null };
  const { courriel, local, domaine } = net;
  const regles = await reglesDe(domaine);
  const accepte: VerdictCourriel = { accepte: true, courriel, canonique: formeCanonique(local, domaine, regles.unifier), domaine };
  if (regles.autorise) return accepte;
  // Un domaine refusé à la main reste refusé, même si l'équipe suspend la liste automatique.
  if (regles.temporaire && (regles.refuserTemporaires || regles.parEquipe)) return { accepte: false, raison: "temporaire", courriel, domaine };
  if (regles.refuserSansServeur) {
    const etat = await recoitDesCourriels(domaine, options.dns);
    if (etat === "sans_serveur") return { accepte: false, raison: "sans_serveur", courriel, domaine };
    if (etat === "panne") console.warn("Courriel : DNS en panne, vérification du serveur sautée");
  }
  return accepte;
}
