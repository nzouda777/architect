import "server-only";
import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";
import { maintenant as heureDuServeur } from "@/server/horloge";

// Un élève peut-il jouer maintenant ? La réponse vient d'ici, jamais du navigateur. L'espace élève et le moteur de parties l'appellent.
// Les jours et les heures sont ceux de Toronto, même la nuit du changement d'heure.

const FUSEAU = "America/Toronto";
const horloge = new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export interface MomentLocal {
  /** « 2026-12-29 ». */
  jour: string;
  /** Minutes depuis minuit, à l'horloge du mur. */
  minutes: number;
  /** 1 pour lundi, 7 pour dimanche. */
  semaine: number;
}
export function momentLocal(d: Date): MomentLocal {
  const p = Object.fromEntries(horloge.formatToParts(d).map((x) => [x.type, x.value]));
  const jour = `${p.year}-${p.month}-${p.day}`;
  return { jour, minutes: Number(p.hour) * 60 + Number(p.minute), semaine: new Date(`${jour}T12:00:00Z`).getUTCDay() || 7 };
}
/** « 2026-12-29 » plus ou moins quelques jours, au calendrier. */
export const decalerJour = (jour: string, jours: number): string => new Date(Date.parse(`${jour}T12:00:00Z`) + jours * 86_400_000).toISOString().slice(0, 10);
/** Le lundi de la semaine de ce jour. */
export const lundiDe = (d: Date): string => {
  const { jour, semaine } = momentLocal(d);
  return decalerJour(jour, 1 - semaine);
};
/** L'instant où l'horloge de Toronto montre cette heure, ce jour-là. */
export function instantLocal(jour: string, minutes: number): Date {
  const vise = Date.parse(`${jour}T00:00:00Z`) + minutes * 60_000;
  let x = vise;
  for (let i = 0; i < 3; i++) {
    const vu = momentLocal(new Date(x));
    x += vise - (Date.parse(`${vu.jour}T00:00:00Z`) + vu.minutes * 60_000);
  }
  return new Date(x);
}

export interface Limites {
  /** Minutes par jour d'école, du lundi au vendredi. `null` : sans limite. */
  ecole: number | null;
  /** Minutes pour toute la fin de semaine, samedi et dimanche ensemble. */
  fin: number | null;
  /** « 07:00 ». */
  avant: string | null;
  apres: string | null;
  /** « Ajouter 10 minutes » : pour ce jour seulement. Le temps et l'heure de fin s'allongent ensemble. */
  bonusLe: string | null;
  bonus: number;
}
export const SANS_LIMITE: Limites = { ecole: null, fin: null, avant: null, apres: null, bonusLe: null, bonus: 0 };

export type DroitDeJouer =
  /** `reste` : minutes encore permises. `jusqua` : l'heure de fin, si le parent en a choisi une. */
  | { peut: true; reste: number | null; jusqua: Date | null }
  | { peut: false; raison: "trop_tot" | "trop_tard" | "temps_fini"; reprise: Date };

const enMinutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const estFinDeSemaine = (m: MomentLocal) => m.semaine >= 6;

/** `jouees` : minutes de jeu à la maison, aujourd'hui, ou samedi et dimanche ensemble. */
export function decider(l: Limites, jouees: number, maintenant: Date): DroitDeJouer {
  const m = momentLocal(maintenant);
  const bonus = l.bonusLe === m.jour ? l.bonus : 0;
  const debut = l.avant ? enMinutes(l.avant) : 0;
  const reprendre = (jours: number) => instantLocal(decalerJour(m.jour, jours), debut);
  if (m.minutes < debut) return { peut: false, raison: "trop_tot", reprise: reprendre(0) };
  const fin = l.apres ? Math.min(enMinutes(l.apres) + bonus, 1440) : null;
  if (fin !== null && m.minutes >= fin) return { peut: false, raison: "trop_tard", reprise: reprendre(1) };
  const permis = estFinDeSemaine(m) ? l.fin : l.ecole;
  const reste = permis === null ? null : permis + bonus - jouees;
  if (reste !== null && reste <= 0) return { peut: false, raison: "temps_fini", reprise: reprendre(estFinDeSemaine(m) ? 8 - m.semaine : 1) };
  return { peut: true, reste, jusqua: fin === null ? null : instantLocal(m.jour, fin) };
}

export async function lireLimites(tx: Tx, eleveId: string): Promise<Limites | null> {
  const [l] = await tx.select().from(t.playLimits).where(eq(t.playLimits.studentId, eleveId));
  return l ? { ecole: l.schoolDayMinutes, fin: l.weekendMinutes, avant: l.notBefore?.slice(0, 5) ?? null, apres: l.notAfter?.slice(0, 5) ?? null, bonusLe: l.bonusOn, bonus: l.bonusMinutes } : null;
}

/** Jeux faits à la maison seulement. Un jeu donné par l'école porte sa classe : il ne compte pas. */
async function minutesJouees(tx: Tx, eleveId: string, m: MomentLocal): Promise<number> {
  const debut = estFinDeSemaine(m) ? decalerJour(m.jour, 6 - m.semaine) : m.jour;
  const p = t.playTime;
  const [r] = await tx.select({ n: sql<number>`coalesce(sum(${p.minutes}), 0)::int` }).from(p).where(and(eq(p.studentId, eleveId), eq(p.activity, "jeu"), isNull(p.classId), gte(p.day, debut), lte(p.day, m.jour)));
  return r?.n ?? 0;
}

/**
 * Cet élève peut-il jouer maintenant ? À appeler avec `avecEleve`, ou avec l'identité d'un de ses parents.
 * `devoir` : le jeu est un devoir ouvert donné par sa classe. Un devoir n'est jamais bloqué. L'appelant l'a vérifié dans `assignment_targets`.
 */
export async function peutJouer(tx: Tx, eleveId: string, o: { devoir?: boolean; maintenant?: Date } = {}): Promise<DroitDeJouer> {
  if (o.devoir) return { peut: true, reste: null, jusqua: null };
  const limites = await lireLimites(tx, eleveId);
  if (!limites) return { peut: true, reste: null, jusqua: null };
  const ici = o.maintenant ?? heureDuServeur();
  return decider(limites, await minutesJouees(tx, eleveId, momentLocal(ici)), ici);
}
