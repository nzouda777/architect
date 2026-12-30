import type { CasDuLot } from "./types";

export const cas: CasDuLot = {
  "sys.supprimerMonCompte": { qui: "autreDirection", valide: () => ({ mot: "SUPPRIMER" }), sansObjet: "Ne touche que le compte de la session" },
  "sys.EtatSuppr": { valide: () => ({}), sansObjet: "Ne lit que l'abonnement de la session" },
};
