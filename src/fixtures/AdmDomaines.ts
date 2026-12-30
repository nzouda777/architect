import type { PropsAdmDomaines } from "@/ecrans/admin/AdmDomaines/AdmDomaines";
import { ADMINISTRATRICE } from "./Admin";

export const AdmDomaines: PropsAdmDomaines = {
  utilisateur: ADMINISTRATRICE,
  refuses: [
    { domaine: "yopmail.com", origine: "automatique", par: null, essais: 6 },
    { domaine: "mailinator.com", origine: "automatique", par: null, essais: 4 },
    { domaine: "exemple-jetable.com", origine: "equipe", par: "Camille", essais: 1 },
  ],
  acceptes: [{ domaine: "erables.ca", ecole: "École des Érables", par: null }],
  regles: { temporaires: true, sansServeur: true, etiquettes: true },
  saisie: "exemple-jetable.com",
  essai: { courriel: "test@yopmail.com", resultat: "temporaire" },
};
