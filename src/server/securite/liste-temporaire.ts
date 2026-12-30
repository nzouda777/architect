import "server-only";
import { disposableEmailBlocklist } from "disposable-email-domains-js";
import { and, eq, sql } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { alerter } from "./alertes";
import { CLE_LISTE, domaineEtParents } from "./courriel";

/** Même source que le paquet. Adresse fixe : aucune valeur ne vient d'un visiteur. */
const SOURCE = "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf";
/** De vraies adresses, jamais bloquées, même si la source se trompe. */
const JAMAIS = ["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.ca", "live.com", "live.ca", "yahoo.com", "yahoo.ca", "icloud.com", "me.com", "privaterelay.appleid.com", "videotron.ca", "sympatico.ca", "bell.net"];
const CHANGEMENT_MAX = 0.2;
const TAILLE_MAX = 5_000_000;

export async function telechargerListe(): Promise<string[]> {
  const r = await fetch(SOURCE, { signal: AbortSignal.timeout(20_000), redirect: "error", cache: "no-store" });
  if (!r.ok) throw new Error(`liste : réponse ${r.status}`);
  const texte = await r.text();
  if (texte.length > TAILLE_MAX) throw new Error("liste : trop longue");
  return texte.split("\n");
}

export function nettoyerListe(lignes: readonly string[]): string[] {
  const propres = lignes.map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#") && l.length <= 253 && /^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(l));
  return [...new Set(propres)].filter((d) => !JAMAIS.some((j) => domaineEtParents(j).includes(d)));
}

export type MiseAJour = { etat: "faite"; nombre: number; ajouts: number; retraits: number } | { etat: "gardee"; raison: "vide" | "changement" | "panne" };

/** Tâche de nuit. Liste vide, injoignable ou changée de plus de 20 % : on garde l'ancienne et on prévient l'équipe. */
export async function mettreAJourListe(charger: () => Promise<readonly string[]> = telechargerListe): Promise<MiseAJour> {
  let nouvelle: string[];
  try {
    nouvelle = nettoyerListe(await charger());
  } catch {
    return garder("panne");
  }
  if (nouvelle.length === 0) return garder("vide");
  const ancienne = await avecSysteme("liste des domaines temporaires", async (tx) => {
    const [enBase] = await tx.select().from(t.platformSettings).where(eq(t.platformSettings.key, CLE_LISTE));
    if (!enBase) return nettoyerListe(disposableEmailBlocklist());
    const lignes = await tx.select({ d: t.emailDomainRules.domain }).from(t.emailDomainRules).where(and(eq(t.emailDomainRules.origin, "automatique"), eq(t.emailDomainRules.rule, "refuse")));
    return lignes.map((l) => l.d);
  });
  const [avant, apres] = [new Set(ancienne), new Set(nouvelle)];
  const ajouts = nouvelle.filter((d) => !avant.has(d)).length;
  const retraits = ancienne.filter((d) => !apres.has(d)).length;
  if ((ajouts + retraits) / Math.max(1, avant.size) > CHANGEMENT_MAX) return garder("changement");
  await avecSysteme("liste des domaines temporaires", async (tx) => {
    const liste = sql`(select jsonb_array_elements_text(${JSON.stringify(nouvelle)}::jsonb))`;
    await tx.execute(sql`delete from email_domain_rules where origin = 'automatique' and domain not in ${liste}`);
    // Une règle de l'équipe sur le même domaine reste en place.
    await tx.execute(sql`insert into email_domain_rules (domain, rule, origin) select d, 'refuse', 'automatique' from jsonb_array_elements_text(${JSON.stringify(nouvelle)}::jsonb) d on conflict (domain) do nothing`);
    const value = { nombre: nouvelle.length, maj: new Date().toISOString() };
    await tx.insert(t.platformSettings).values({ key: CLE_LISTE, value }).onConflictDoUpdate({ target: t.platformSettings.key, set: { value, updatedAt: new Date() } });
  });
  return { etat: "faite", nombre: nouvelle.length, ajouts, retraits };
}

async function garder(raison: "vide" | "changement" | "panne"): Promise<MiseAJour> {
  await alerter({ genre: "incident", details: { sujet: "liste_temporaire", raison } });
  return { etat: "gardee", raison };
}
