/**
 * Les courriels de paiement partent : `src/server/paiement/courriels.ts` les déduit de la base, une seule fois chacun.
 * À repasser à `false` si leur envoi s'arrête : aucune page ne promet alors un courriel.
 */
export const COURRIELS_PRETS: boolean = true;
