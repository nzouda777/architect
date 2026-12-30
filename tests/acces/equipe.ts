import type { CasDuLot } from "./types";

const plateforme = "Réglage de toute la plateforme, réservé au rôle administration";

export const cas: CasDuLot = {
  "equipe.reglerEntretien": { valide: () => ({ actif: false }), sansObjet: plateforme },
};
