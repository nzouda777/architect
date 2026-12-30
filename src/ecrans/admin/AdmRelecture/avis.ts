/** Les quatre points à cocher avant de publier. */
export const CONTROLES = ["faits", "niveau", "droits", "eleves"] as const;
export type Controle = (typeof CONTROLES)[number];
/** Ce qu'on dit d'une ligne. « faux » empêche de publier. */
export const AVIS = ["exact", "vague", "difficile", "faux"] as const;
export type Avis = (typeof AVIS)[number];
export const DECISIONS = ["publie", "correction", "refuse"] as const;
export type Decision = (typeof DECISIONS)[number];
export const COMMENTAIRE_MAX = 1000;
