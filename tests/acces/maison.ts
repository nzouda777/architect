import type { CasDuLot } from "./types";

const soi = "Ne touche que l'élève de la session : la demande ne porte que le nom d'un décor";
export const cas: CasDuLot = {
  "eleve.ElvMaison": { valide: () => ({}), sansObjet: soi },
  "maison.acheter": { valide: () => ({ decor: "erable" }), sansObjet: soi },
  "maison.poser": { valide: () => ({ decor: "erable", pose: false }), sansObjet: soi },
};
