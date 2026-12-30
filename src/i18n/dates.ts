const FUSEAU = "America/Toronto";
const jourDe = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, dateStyle: "short" }).format(d);

/** « 8 h 02 », à l'heure de Toronto. */
export function heure(d: Date): string {
  const p = new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const v = (type: string) => p.find((x) => x.type === type)?.value ?? "";
  return `${Number(v("hour"))} h ${v("minute")}`;
}

/** Aujourd'hui, hier, ou la date écrite. */
export function jour(d: Date, maintenant: Date): string {
  if (jourDe(d) === jourDe(maintenant)) return "aujourd'hui";
  if (jourDe(d) === jourDe(new Date(maintenant.getTime() - 86_400_000))) return "hier";
  return new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, day: "numeric", month: "long", ...(jourDe(d).slice(0, 4) === jourDe(maintenant).slice(0, 4) ? {} : { year: "numeric" }) }).format(d);
}
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Hier, 23 h 41 ». */
export const momentTitre = (d: Date, maintenant: Date): string => `${majuscule(jour(d, maintenant))}, ${heure(d)}`;
/** « hier à 16 h 20 », dans une phrase. */
export const momentPhrase = (d: Date, maintenant: Date): string => `${/^\d/.test(jour(d, maintenant)) ? "le " : ""}${jour(d, maintenant)} à ${heure(d)}`;
