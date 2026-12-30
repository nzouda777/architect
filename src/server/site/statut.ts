import "server-only";
import { desc, eq } from "drizzle-orm";
import type { EtatService, Incident, NomService } from "@/ecrans/site/SitStatut/SitStatut";
import { sansIdentite, t } from "@/server/db";
import { reseauBloque } from "@/server/securite/limiter";

// L'état du service. « En service » veut dire mesuré : soit à l'instant par cette page, soit par une tâche, il y a moins de quinze minutes.
// Sans mesure récente, la page le dit. Elle ne suppose jamais que tout va bien.

export const SERVICES: readonly NomService[] = ["jeux", "ia", "connexion", "paiements", "exports"];
export const FRAICHEUR_MS = 15 * 60_000;
const LENT_MS = 1500;
const ATTENTE_MS = 4000;

export interface StatutMesure {
  verifieLe: Date;
  services: { nom: NomService; etat: EtatService }[];
  /** `null` : la liste n'a pas pu être lue. */
  incidents: Incident[] | null;
}

async function limiterAttente<T>(f: () => Promise<T>): Promise<T> {
  let minuterie: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([f(), new Promise<never>((_, non) => (minuterie = setTimeout(() => non(new Error("trop long")), ATTENTE_MS)))]);
  } finally {
    clearTimeout(minuterie);
  }
}
/** Fait vraiment travailler le service et regarde sa réponse et sa durée. */
export async function mesurer(sonde: () => Promise<unknown>): Promise<EtatService> {
  const debut = performance.now();
  try {
    await limiterAttente(sonde);
    return performance.now() - debut > LENT_MS ? "ralenti" : "en_service";
  } catch {
    return "en_panne";
  }
}

export interface Releve {
  service: string;
  status: Exclude<EtatService, "inconnu">;
  checkedAt: Date;
}
/** Un relevé trop vieux, ou daté du futur, ne prouve rien. */
export function etatDuReleve(r: Releve | undefined, instant: number): EtatService {
  if (!r) return "inconnu";
  const age = instant - r.checkedAt.getTime();
  return age >= -60_000 && age <= FRAICHEUR_MS ? r.status : "inconnu";
}

async function relever(): Promise<StatutMesure> {
  const [jeux, connexion, lus] = await Promise.all([
    mesurer(() => sansIdentite((tx) => tx.select({ jeu: t.gameTemplates.slug }).from(t.gameTemplates).limit(1))),
    // La même lecture que fait chaque demande de lien : la base des connexions répond-elle ?
    mesurer(() => reseauBloque("mesure du service")),
    limiterAttente(() =>
      sansIdentite(async (tx) => ({
        releves: await tx.select({ service: t.serviceChecks.service, status: t.serviceChecks.status, checkedAt: t.serviceChecks.checkedAt }).from(t.serviceChecks).where(eq(t.serviceChecks.public, true)),
        incidents: await tx.select({ titre: t.serviceIncidents.title, debut: t.serviceIncidents.startedAt, fin: t.serviceIncidents.resolvedAt }).from(t.serviceIncidents).orderBy(desc(t.serviceIncidents.startedAt)).limit(5),
      })),
    ).catch(() => null),
  ]);
  const verifieLe = new Date();
  const releve = (nom: NomService) => etatDuReleve(lus?.releves.find((r) => r.service === nom), verifieLe.getTime());
  // L'envoi des courriels ne se mesure pas ici : sans relevé récent, une connexion qui répond ne suffit pas à dire « en service ».
  const etats: Record<NomService, EtatService> = { jeux, connexion: connexion === "en_service" ? releve("connexion") : connexion, ia: releve("ia"), paiements: releve("paiements"), exports: releve("exports") };
  return { verifieLe, services: SERVICES.map((nom) => ({ nom, etat: etats[nom] })), incidents: lus?.incidents ?? null };
}

const DUREE_MEMOIRE_MS = 30_000;
let memoire: { jusqua: number; statut: Promise<StatutMesure> } | undefined;
/** Au plus une mesure toutes les 30 secondes : une foule sur cette page pendant une panne n'aggrave pas la panne. */
export function lireStatut(): Promise<StatutMesure> {
  if (!memoire || memoire.jusqua < Date.now()) memoire = { jusqua: Date.now() + DUREE_MEMOIRE_MS, statut: relever() };
  return memoire.statut;
}
