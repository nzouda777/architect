/**
 * Un titre après deux-points : « Les animaux » devient « Leçon 2 : les animaux ».
 * Seul un article perd sa majuscule. « Québec » ou « Trouver le mot » restent comme l'enseignant les a écrits.
 */
export const apresDeuxPoints = (titre: string): string => (/^(?:Le|La|Les|Un|Une|Des|Du) |^L['’]/.test(titre) ? titre.charAt(0).toLowerCase() + titre.slice(1) : titre);
