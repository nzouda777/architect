import { heure, jour, momentTitre } from "./dates";

const FUSEAU = "America/Toronto";
const jourDe = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, dateStyle: "short" }).format(d);
const ecart = (a: Date, b: Date) => Math.round((Date.parse(jourDe(a)) - Date.parse(jourDe(b))) / 86_400_000);

/** « aujourd'hui », « demain », « vendredi », puis « le 8 janvier ». */
export function echeance(d: Date, maintenant: Date): string {
  const n = ecart(d, maintenant);
  if (n === 0) return "aujourd'hui";
  if (n === 1) return "demain";
  if (n > 1 && n < 7) return new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, weekday: "long" }).format(d);
  return `le ${jour(d, maintenant)}`;
}
/** « Ce matin, 8 h 05 », « Hier, 18 h 40 ». */
export function momentMessage(d: Date, maintenant: Date): string {
  const matin = ecart(d, maintenant) === 0 && Number(new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, hour: "2-digit", hourCycle: "h23" }).format(d)) < 12;
  return matin ? `Ce matin, ${heure(d)}` : momentTitre(d, maintenant);
}
/** « 21 décembre 2026 ». Un jour du calendrier (« 2026-12-21 ») ou un instant. */
export const dateLongue = (d: Date | string): string => new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, day: "numeric", month: "long", year: "numeric" }).format(typeof d === "string" ? new Date(`${d}T12:00:00Z`) : d);
/** Jours entiers entre aujourd'hui et un jour du calendrier. */
export const joursAvant = (jourFin: string, maintenant: Date): number => Math.round((Date.parse(jourFin) - Date.parse(jourDe(maintenant))) / 86_400_000);
