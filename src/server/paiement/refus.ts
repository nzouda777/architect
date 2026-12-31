// Ce que garde `refunds.details`, en texte. D'abord les mots de la personne, puis la réponse de l'équipe quand la demande est refusée.
// À remplacer par une colonne le jour où le schéma en a une.
export const DETAIL_ECOLE = "Licence d'école : temps non utilisé";

const SEPARATEUR = "\n\n--- Réponse ---\n";
export const joindreReponse = (detail: string | null, reponse: string): string => `${(detail ?? "").replaceAll(SEPARATEUR, "\n")}${SEPARATEUR}${reponse}`;
export const lireReponse = (detail: string | null): string | null => detail?.split(SEPARATEUR)[1]?.trim() || null;
