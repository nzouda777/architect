import "server-only";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { jourCourt } from "@/i18n/dates-admin";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { decalerJour, momentLocal } from "@/server/temps-de-jeu";
import { texte } from "./commun";

// Les chiffres de la dernière nuit mesurée, et ceux d'environ un mois avant. Un chiffre absent se dit « pas encore mesuré » : il n'est jamais remplacé par zéro.

const d = t.metricsDaily;
/** Au-delà, le détail dit la date de la mesure. */
const VIEUX_JOURS = 2;
const l = (cle: string, v?: Record<string, string | number>) => texte(`Admin.listes.${cle}` as never, v as never) as string;
export const ecrireNombre = (n: number): string => n.toLocaleString("fr-CA");

export interface Mesures {
  /** `null` : pas mesuré cette nuit-là. */
  lire: (metric: string, dimension?: string) => number | null;
  avant: (metric: string) => number | null;
  /** Date écrite, quand la dernière mesure est vieille. */
  vieux: string | null;
}
export async function lireMesures(tx: Tx): Promise<Mesures> {
  const aujourdhui = momentLocal(maintenant()).jour;
  // « parties_jouees » se rattrape sur sept jours : elle ne dit pas quand la dernière nuit complète a eu lieu.
  const nuit = async (jusqua: string, depuis?: string) =>
    (await tx.select({ jour: d.day }).from(d).where(and(eq(d.metric, "eleves_actifs_7j"), lte(d.day, jusqua), depuis ? gte(d.day, depuis) : undefined)).orderBy(desc(d.day)).limit(1))[0]?.jour;
  const jour = await nuit(aujourdhui);
  const jourAvant = jour && (await nuit(decalerJour(jour, -28), decalerJour(jour, -35)));
  const table = async (j: string | undefined) => new Map(j ? (await tx.select().from(d).where(eq(d.day, j))).map((x) => [`${x.metric}|${x.dimension}`, x.value]) : []);
  const [la, avant] = [await table(jour), await table(jourAvant)];
  return {
    lire: (m, dim = "") => la.get(`${m}|${dim}`) ?? null,
    avant: (m) => avant.get(`${m}|`) ?? null,
    vieux: jour && jour < decalerJour(aujourdhui, -VIEUX_JOURS) ? jourCourt(new Date(`${jour}T17:00:00Z`)) : null,
  };
}

export type Chiffre = { valeur: string; detail: string };
/** Une valeur et son détail, ou l'aveu qu'elle manque. */
export function chiffre(m: Mesures, metric: string, detail: string | null, ecrire: (n: number) => string = ecrireNombre): Chiffre {
  const n = m.lire(metric);
  if (n === null) return { valeur: "–", detail: l("pasMesure") };
  return { valeur: ecrire(n), detail: m.vieux ? l("mesureLe", { date: m.vieux }) : (detail ?? "") };
}
/** « +18 % en un mois », « −3 en un mois », « comme il y a un mois ». */
export function evolution(m: Mesures, metric: string, pourcent: boolean): string {
  const [n, avant] = [m.lire(metric), m.avant(metric)];
  if (n === null || avant === null || (pourcent && avant === 0)) return l("sansComparaison");
  const ecart = Math.round(pourcent ? ((n - avant) / avant) * 100 : n - avant);
  if (ecart === 0) return l("stable");
  return l(pourcent ? "ecartPourcent" : "ecart", { n: `${ecart > 0 ? "+" : "−"}${ecrireNombre(Math.abs(ecart))}` });
}
/** Un détail écrit à partir d'une autre mesure. `null` si elle manque. */
export const detailDe = (m: Mesures, metric: string, cle: string, ecrire: (n: number) => string = ecrireNombre, dimension = ""): string | null => {
  const n = m.lire(metric, dimension);
  return n === null ? null : l(cle, { n: ecrire(n) });
};
export const ecrireListe = l;
