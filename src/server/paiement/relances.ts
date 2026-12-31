import { ajouterJours, jourIso, jourMois } from "@/i18n/dates-prof";

/** Les relances à régler dans Stripe : trois, quatre, puis sept jours après l'essai d'avant. En tout, quatorze jours. */
export const RELANCES_JOURS = [3, 4, 7] as const;

/** Pour un courriel : « le 1er, le 5 et le 12 février ». Le mois s'écrit une fois. */
export function ecrireEssaisCourts(refuseLe: Date, prochain: Date | null): string | null {
  return ecrireEssais(refuseLe, prochain)?.replace(/( \p{L}+)(?=(?:,| et) le \d+(?:er)?\1)/gu, "") ?? null;
}

const liste = new Intl.ListFormat("fr-CA", { type: "conjunction" });
/** « le 1er février, le 5 février et le 12 février » : la prochaine relance annoncée par Stripe, puis celles qui suivent. */
export function ecrireEssais(refuseLe: Date, prochain: Date | null): string | null {
  if (!prochain) return null;
  const premier = jourIso(prochain);
  let jour = jourIso(refuseLe);
  const tous = RELANCES_JOURS.map((n) => (jour = ajouterJours(jour, n)));
  return liste.format([premier, ...tous.filter((j) => j > ajouterJours(premier, 1))].map((j) => `le ${jourMois(new Date(`${j}T17:00:00Z`))}`));
}
