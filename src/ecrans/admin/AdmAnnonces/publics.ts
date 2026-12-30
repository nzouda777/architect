import { sansAccents } from "@/jeux/contenu/modeles";

export const PUBLICS = ["enseignants", "parents", "ecoles", "eleves"] as const;
export type Public = (typeof PUBLICS)[number];
export const MESSAGE_MAX = 300;

/** Un texte qui parle d'argent ou de vente. Prudent exprès : devant un enfant, le doute suffit. */
export const parleDeVente = (texte: string): boolean => /\$|\b(?:dollars?|prix|abonn\w*|rabais|promo\w*|achat\w*|achet\w*|payer|payant\w*|paiements?|soldes?|tarifs?|cartes? de credit|forfaits?|premium)\b/.test(sansAccents(texte));
