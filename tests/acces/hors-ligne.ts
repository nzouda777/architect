import { avecEleve } from "@/server/db";
import { preparerPaquet } from "@/server/jeux/hors-ligne";
import type { Monde } from "../base/monde";
import type { CasDuLot } from "./types";

const billet = async (eleveId: string) => {
  const j = (await avecEleve(eleveId, (tx) => preparerPaquet(tx, { eleveId }))).jeux[0]!;
  return { billet: j.billet, signature: j.signature, debut: Date.now(), gestes: [{ g: { passer: true }, t: 0 }] };
};
export const cas: CasDuLot = {
  "eleve.ElvHors": { valide: () => ({}), sansObjet: "La page ne reçoit aucun identifiant. Le repère de l'appareil vient de la session." },
  "hors.preparer": { valide: () => ({}), sansObjet: "Prépare les jeux de l'élève de la session. Rien n'est lu dans la demande." },
  "hors.envoyer": { valide: (m: Monde) => billet(m.ana), sansObjet: "Le billet est signé pour l'élève de la session. Celui d'un autre répond « refusee » et n'écrit rien : voir hors-ligne.test.ts." },
};
