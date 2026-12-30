import type { CasDuLot } from "./types";

/**
 * Toutes les portes du site public sont ouvertes à tous : `tests/base/recensement.test.ts` les attaque seul (rien, valeurs absurdes, autre origine).
 * Ce qui leur est propre est dans `tests/base/site.test.ts` : robot, limites, adresse temporaire, témoins, montants.
 */
export const cas: CasDuLot = {};
