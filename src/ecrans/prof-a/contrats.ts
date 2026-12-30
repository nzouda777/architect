/** Classe vers PrfRecherche : ce que l'enseignant a tapé, dans `sessionStorage`. La page de recherche le lit puis l'efface. */
export const CLE_RECHERCHE = "architect.recherche";

// Valeurs communes à l'écran et au serveur. Ici et non dans un composant client : le serveur n'en recevrait qu'une référence.
export const ESTIMATIONS = ["presque_tous", "moitie", "peu"] as const;
export const AVIS = ["a_revoir", "bien", "tres_bien"] as const;
