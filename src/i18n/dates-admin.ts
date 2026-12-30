import { jour } from "./dates";

const FUSEAU = "America/Toronto";
const ecrire = (o: Intl.DateTimeFormatOptions, d: Date) => new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, ...o }).format(d);

/** « 27 déc. » */
export const jourCourt = (d: Date): string => ecrire({ day: "numeric", month: "short" }, d);
/** « Hier », « Aujourd'hui », « 3 octobre ». */
export const jourTitre = (d: Date, maintenant: Date): string => {
  const j = jour(d, maintenant);
  return j.charAt(0).toUpperCase() + j.slice(1);
};
/** « 27 décembre », avec l'année si elle est différente. */
export const jourMois = (d: Date, maintenant: Date): string =>
  ecrire({ day: "numeric", month: "long", ...(ecrire({ year: "numeric" }, d) === ecrire({ year: "numeric" }, maintenant) ? {} : { year: "numeric" }) }, d);
