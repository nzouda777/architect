import "server-only";
import type { Source } from "@/jeux/moteur";
import type { DonneesIntro } from "@/jeux/partie";
import { sansIdentite } from "@/server/db";
import { JEUX_ARCHITECT } from "@/server/db/socle/jeux";
import { estActif } from "@/server/modeles";

export interface ContenuEssai {
  intro: DonneesIntro;
  source: Source;
}

/** Le jeu d'Architect de ce modèle, avec ses réponses : il est public et ne rapporte rien. `null` : l'équipe a fermé ce modèle. */
export async function lireEssai(modele: string): Promise<ContenuEssai | null> {
  const x = JEUX_ARCHITECT.find((j) => j.modele === modele);
  if (!x) return null;
  // Base en panne : l'essai reste ouvert. Rien n'y est lu ni écrit d'autre, et ce contenu est public.
  const ouvert = await sansIdentite((tx) => estActif(tx, modele)).catch(() => true);
  if (!ouvert) return null;
  return {
    intro: { modele, titre: x.titre, architect: true, matiere: x.matiere, minutes: x.minutes ?? null, enCours: false, defi: null },
    source: { contenu: x.contenu ?? {}, lignes: x.lignes.map(([prompt, answer, explanation, choices], i) => ({ id: String(i), prompt, answer, ...(explanation ? { explanation } : {}), ...(choices ? { choices } : {}) })) },
  };
}
