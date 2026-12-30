import type { ComponentProps } from "react";
import type { AdmModele as Ecran } from "@/ecrans/admin/AdmModele/AdmModele";
import { DEPART_MOTS } from "@/ecrans/admin/AdmModele/reglages";
import { cheminEssai } from "@/ecrans/site/SitJeux/jeux";
import { ADMINISTRATRICE } from "./Admin";

export const AdmModele: ComponentProps<typeof Ecran> = {
  utilisateur: ADMINISTRATRICE,
  slug: "mots",
  nom: "Forêt des mots",
  nomAdulte: "Trouver le mot",
  actif: true,
  version: 3,
  brouillon: null,
  reglages: DEPART_MOTS,
  essai: cheminEssai("mots"),
  versions: [
    { id: "exemple-3", version: 3, etat: "en_service" },
    { id: "exemple-2", version: 2, etat: "retiree" },
  ],
  exemple: true,
};
