// Dates de l'espace enseignant, à l'heure de Toronto. Aucune donnée, aucun accès au serveur : l'écran et le serveur s'en servent.
const FUSEAU = "America/Toronto";
const JOUR = 86_400_000;
const format = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, ...o });
/** « 1er janvier », comme on l'écrit. */
const premier = (s: string) => s.replace(/(^|\s)1(?=\s\p{L})/u, "$11er");
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « 2026-12-29 » : le jour du calendrier à Toronto. */
export const jourIso = (d: Date): string => new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, dateStyle: "short" }).format(d);
/** Midi, heure universelle : le jour écrit reste le même partout. */
const midi = (iso: string) => new Date(`${iso}T17:00:00Z`);
export const ajouterJours = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * JOUR).toISOString().slice(0, 10);
/** 1 pour lundi, 7 pour dimanche. */
export const jourSemaine = (iso: string): number => new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
export const lundiDe = (iso: string): string => ajouterJours(iso, 1 - jourSemaine(iso));
/** Nombre de jours de calendrier entre deux moments. */
export const joursEntre = (a: Date, b: Date): number => Math.round((Date.parse(jourIso(b)) - Date.parse(jourIso(a))) / JOUR);
/** Du lundi au dimanche : la dernière semaine finie. */
export function derniereSemaine(maintenant: Date): { debut: string; fin: string } {
  const debut = ajouterJours(lundiDe(jourIso(maintenant)), -7);
  return { debut, fin: ajouterJours(debut, 6) };
}

/** « 16 h », « 8 h 30 ». */
export function heureCourte(d: Date): string {
  const p = format({ hour: "numeric", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const v = (type: string) => p.find((x) => x.type === type)?.value ?? "";
  return `${Number(v("hour"))} h${v("minute") === "00" ? "" : ` ${v("minute")}`}`;
}
/** « 4 janvier » */
export const jourMois = (d: Date): string => premier(format({ day: "numeric", month: "long" }).format(d));
/** « 18 déc. » */
export const jourCourt = (d: Date): string => premier(format({ day: "numeric", month: "short" }).format(d));
/** « vendredi 8 janvier » */
export const jourNomme = (d: Date): string => premier(format({ weekday: "long", day: "numeric", month: "long" }).format(d));
/** « Mardi 29 décembre 2026 » */
export const jourComplet = (d: Date): string => majuscule(premier(format({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d)));
const nomJour = (d: Date) => format({ weekday: "long" }).format(d);
const proche = (d: Date, maintenant: Date) => {
  const n = joursEntre(maintenant, d);
  return n >= 0 && n < 7;
};
/** « Vendredi, 16 h » dans les sept jours, sinon « 8 janvier, 16 h ». */
export const echeance = (d: Date, maintenant: Date): string => `${proche(d, maintenant) ? majuscule(nomJour(d)) : jourMois(d)}, ${heureCourte(d)}`;
/** « vendredi 16 h », dans une phrase. */
export const echeancePhrase = (d: Date, maintenant: Date): string => (proche(d, maintenant) ? `${nomJour(d)} ${heureCourte(d)}` : `le ${jourMois(d)}, ${heureCourte(d)}`);
/** « Vendredi », ou « 8 janvier » s'il est loin. */
export const jourProche = (d: Date, maintenant: Date): string => (proche(d, maintenant) ? majuscule(nomJour(d)) : jourMois(d));
/** « lundi matin », ou « le 14 janvier » s'il est loin. */
export const ouverture = (d: Date, maintenant: Date): string => (proche(d, maintenant) ? `${nomJour(d)} ${Number(heureCourte(d).split(" ")[0]) < 12 ? "matin" : "après-midi"}` : `le ${jourMois(d)}`);
/** « du 21 au 27 décembre », « du 28 décembre au 3 janvier ». */
export function periode(debut: string, fin: string): { du: string; au: string } {
  const jour = Number(debut.slice(8));
  return { du: debut.slice(0, 7) === fin.slice(0, 7) ? (jour === 1 ? "1er" : String(jour)) : jourMois(midi(debut)), au: jourMois(midi(fin)) };
}
export const jourMoisIso = (iso: string): string => jourMois(midi(iso));
export const jourNommeIso = (iso: string): string => majuscule(jourNomme(midi(iso)));
/** « novembre » */
export const moisIso = (iso: string): string => format({ month: "long" }).format(midi(iso));

// ---------------------------------------------------------------- Dates tapées dans un champ

/** Ce que le champ montre au départ : « 4 janvier 2027 », « 8 janvier 2027, 16 h ». */
export const ecrireJour = (d: Date): string => premier(format({ day: "numeric", month: "long", year: "numeric" }).format(d));
export const ecrireMoment = (d: Date): string => `${ecrireJour(d)}, ${heureCourte(d)}`;

const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** Une heure de Toronto, en temps universel. Juste aussi les jours où l'heure change. */
export function aToronto(iso: string, heures: number, minutes = 0): Date {
  const vise = Date.parse(`${iso}T${String(heures).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00Z`);
  const lu = (d: Date) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  };
  let d = new Date(vise);
  for (let i = 0; i < 2; i++) d = new Date(d.getTime() + vise - lu(d));
  return d;
}

/**
 * Lit « 4 janvier 2027 », « 8 janvier, 16 h 30 », « 2027-01-08 16:30 » ou « 8/1/2027 » (jour d'abord). Sans année : la prochaine fois.
 * `null` : pas une date, ou une date qui n'existe pas (31 février).
 */
export function lireDate(texte: string, maintenant: Date, heureParDefaut: { h: number; min?: number }): Date | null {
  const s = texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ /g, " ").trim().replace(/^le\s+/, "").replace(/^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s+/, "");
  const m = /^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2})\/(\d{4})|(\d{1,2})(?:er)?\s+([a-z]+)\.?(?:\s+(\d{4}))?)(?:\s*,\s*|\s+a\s+|\s+)?(?:(\d{1,2})\s*(?:h|:)\s*(\d{2})?)?$/.exec(s);
  if (!m) return null;
  let annee = Number(m[1] ?? m[6] ?? m[9] ?? NaN);
  const jour = Number(m[3] ?? m[4] ?? m[7]);
  const nom = m[8];
  const trouve = nom && nom.length >= 3 ? MOIS.filter((x) => x.startsWith(nom)) : [];
  const mois = nom ? (trouve.length === 1 ? MOIS.indexOf(trouve[0]!) + 1 : NaN) : Number(m[2] ?? m[5]);
  const [h, min] = m[10] === undefined ? [heureParDefaut.h, heureParDefaut.min ?? 0] : [Number(m[10]), Number(m[11] ?? 0)];
  if (!mois || h > 23 || min > 59) return null;
  const iso = (a: number) => `${a}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
  if (Number.isNaN(annee)) {
    annee = Number(jourIso(maintenant).slice(0, 4));
    if (iso(annee) < jourIso(maintenant)) annee++;
  }
  const d = new Date(`${iso(annee)}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso(annee)) return null;
  return aToronto(iso(annee), h, min);
}
