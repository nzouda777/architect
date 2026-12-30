import "server-only";
import { eq, isNull, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";

/** Cent briques par niveau (ElvProfil, ElvMaison). */
export const BRIQUES_PAR_NIVEAU = 100;
export interface Niveau {
  niveau: number;
  /** « Encore 60 briques. » */
  encore: number;
  /** De 0 à 100, pour la barre. */
  avance: number;
}
/** `gagnees` : depuis le début, jamais le solde. */
export function niveauDe(gagnees: number): Niveau {
  const g = Math.max(0, gagnees);
  const dedans = g % BRIQUES_PAR_NIVEAU;
  return { niveau: Math.floor(g / BRIQUES_PAR_NIVEAU) + 1, encore: BRIQUES_PAR_NIVEAU - dedans, avance: (dedans * 100) / BRIQUES_PAR_NIVEAU };
}

export interface Briques extends Niveau {
  /** Ce qui reste à dépenser. */
  solde: number;
  gagnees: number;
}
/**
 * Le solde et le niveau d'un élève, calculés ensemble. Acheter un décor baisse le solde, jamais le niveau :
 * une ligne liée à un décor ne compte pas dans les briques gagnées. Une correction d'une partie refusée, oui.
 */
export async function lireBriques(tx: Tx, eleveId: string): Promise<Briques> {
  const b = t.brickLedger;
  const [r] = await tx
    .select({ solde: sql<number>`coalesce(sum(${b.delta}), 0)::int`, gagnees: sql<number>`coalesce(sum(${b.delta}) filter (where ${isNull(b.houseItemId)}), 0)::int` })
    .from(b)
    .where(eq(b.studentId, eleveId));
  const { solde, gagnees } = r ?? { solde: 0, gagnees: 0 };
  return { solde, gagnees, ...niveauDe(gagnees) };
}
