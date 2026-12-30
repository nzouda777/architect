import { uuidV7 } from "@/server/db/uuid";
import type { CasDuLot } from "./types";

const plateforme = "Réglage de toute la plateforme, réservé au rôle administration";

export const cas: CasDuLot = {
  "equipe.reglerEntretien": { valide: () => ({ actif: false }), sansObjet: plateforme },
  "equipe.suspendreCompte": { valide: (m) => ({ compte: m.autreDirection, suspendre: false, motif: "Essai du recensement" }), autre: () => ({ compte: uuidV7(), suspendre: true, motif: "Essai du recensement" }) },
};
