import "server-only";
import { and, eq, isNull, type SQL } from "drizzle-orm";
import type { ClasseVue, EtatIA, QuotaVue } from "@/ecrans/ia/contrats";
import { jourMoisIso } from "@/i18n/dates-prof";
import { avecSysteme, t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { lireOffre, type Offre } from "@/server/prof-b/offre";
import { estArrete } from "@/server/securite/drapeaux";
import { epuise, lireRegles } from "./budget";
import { modeleCourant } from "./modele";

/** Qui se sert du moteur : un enseignant sur ses cours, ou un membre de l'équipe sur les siens. */
export interface Acteur {
  userId: string;
  equipe: boolean;
}
/**
 * Où écrire. La base ne laisse pas encore l'équipe écrire dans `ai_jobs` : ses tâches passent par le rôle système, après le contrôle de son rôle
 * (`definirAction`) et de sa ligne (`monCours`). Chaque requête filtre en plus sur la personne : c'est la seule barrière qui reste, elle est écrite partout.
 */
export const ecrire = <T>(a: Acteur, tx: Tx, f: (x: Tx) => Promise<T>): Promise<T> => (a.equipe ? avecSysteme("moteur IA de l'équipe", f) : f(tx));

export const aMoi = (a: Pick<Acteur, "userId">, id: string): SQL => and(eq(t.courses.id, id), eq(t.courses.ownerId, a.userId), isNull(t.courses.deletedAt))!;
export const monCours = async (tx: Tx, id: string, qui: Pick<Acteur, "userId">): Promise<boolean> => (await tx.select({ id: t.courses.id }).from(t.courses).where(aMoi(qui, id))).length > 0;
/** Une proposition d'un de mes cours. */
export const maTache = async (tx: Tx, id: string, qui: Pick<Acteur, "userId">): Promise<boolean> =>
  (await tx.select({ id: t.aiJobs.id }).from(t.aiJobs).innerJoin(t.courses, eq(t.courses.id, t.aiJobs.courseId)).where(and(eq(t.aiJobs.id, id), eq(t.aiJobs.userId, qui.userId), eq(t.aiJobs.kind, "proposition"), eq(t.courses.ownerId, qui.userId), isNull(t.courses.deletedAt)))).length > 0;

/** L'IA répond-elle, et sinon pourquoi. Sans détail technique : la personne va au Studio, qui marche toujours. */
export async function etatIA(): Promise<EtatIA> {
  const m = modeleCourant();
  if (!m) return { ouverte: false, raison: "cle" };
  if (await estArrete("ia")) return { ouverte: false, raison: "arret" };
  if (await avecSysteme("budget de l'IA", async (tx) => epuise(tx, await lireRegles(tx)))) return { ouverte: false, raison: "budget" };
  return { ouverte: true, essai: m.reglages.fournisseur === "essai" };
}
export const quotaVue = (o: Offre): QuotaVue => ({ max: o.jeux.max, utilises: o.jeux.utilises, repart: jourMoisIso(o.repart), gratuit: o.genre === "gratuite" });
export const offreDe = (tx: Tx, a: Pick<Acteur, "userId">) => lireOffre(tx, a, maintenant());
export const classeVue = (c: { id: string; nom: string; annee: number | null }): ClasseVue => ({ id: c.id, nom: c.nom, annee: c.annee });
