/** Classe vers PrfRecherche : ce que l'enseignant a tapé, dans `sessionStorage`. La page de recherche le lit puis l'efface. */
export const CLE_RECHERCHE = "architect.recherche";

// Valeurs communes à l'écran et au serveur. Ici et non dans un composant client : le serveur n'en recevrait qu'une référence.
export const ESTIMATIONS = ["presque_tous", "moitie", "peu"] as const;
export const AVIS = ["a_revoir", "bien", "tres_bien"] as const;
/** Triangle, losange, cercle, carré : au tableau et sur les cartons imprimés, dans le même ordre. */
export const FORMES = ["M20 3L38 36H2Z", "M20 2L38 20L20 38L2 20Z", "M20 2A18 18 0 1 1 19.9 2Z", "M4 4H36V36H4Z"] as const;

/** Écran sans maquette : il n'est pas dans `src/routes.ts`, qui suit `reference/ecrans.json`. */
export const cheminEquipes = (classe: string): string => `/enseignant/classes/${encodeURIComponent(classe)}/equipes`;
