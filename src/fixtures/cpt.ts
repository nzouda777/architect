// États des maquettes du groupe « Comptes et connexion ». Pour /ref seulement : la vraie application ne remplit rien d'avance.
import type { ComponentProps } from "react";
import type { CptAccord as Accord } from "@/ecrans/cpt/CptAccord/CptAccord";
import type { PropsAppareils } from "@/ecrans/cpt/CptAppareils/CptAppareils";
import type { PropsInvitation } from "@/ecrans/cpt/CptInvitation/CptInvitation";
import { PERSONNAGES } from "@/ui/Personnes";

export const CptLien = { courriel: "melanie.gagnon@erables.ca" };
export const CptDouble = { code: "4821" };
export const CptEleve = {
  code: "FORET-28",
  eleves: [
    { id: "naomi", nom: "Naomi K.", personnage: PERSONNAGES.soleil },
    { id: "liam", nom: "Liam R.", personnage: PERSONNAGES.ciel },
    { id: "aicha", nom: "Aïcha B.", personnage: PERSONNAGES.saumon },
    { id: "felix", nom: "Félix G.", personnage: PERSONNAGES.menthe },
  ],
};
export const CptImage = { prenom: "Naomi", personnage: PERSONNAGES.soleil };
export const CptProfils = {
  enfants: [
    { id: "naomi", prenom: "Naomi", annee: 4, personnage: PERSONNAGES.soleil },
    { id: "isaac", prenom: "Isaac", annee: 3, personnage: PERSONNAGES.azur },
  ],
};
export const CptParent = { prenom: "Naomi", code: "FORET-28", annees: [4, 3, 5, 6], naissances: [2017, 2016, 2018, 2015] };
export const CptAccord: ComponentProps<typeof Accord> = {
  prenom: "Naomi",
  points: {
    compte: { titre: "Créer son compte", detail: "Prénom, classe, réponses aux jeux et progrès" },
    tournois: { titre: "Jouer dans les tournois", detail: "Sous un pseudo, avec sa ligue seulement" },
    partage: { titre: "Partager ses progrès avec son enseignante", detail: "Uniquement pour la classe 4e A" },
  },
  choix: { compte: true, tournois: false, partage: true },
  signataire: "Nadia Keïta",
};
export const CptAccordOk = { prenom: "Naomi", classe: "4e A" };
export const CptRefus = { prenom: "Naomi" };
export const CptInvitation: PropsInvitation = { genre: "enseignant", ecole: "École des Érables", invitePar: "Karim Haddad", courriel: "sophie.roy@erables.ca", nom: "Sophie Roy" };
export const CptBloque = { secondes: 14 * 60 };
export const CptMail = { courriel: "nadia@yopmail.com", domaine: "yopmail.com" };
export const CptAppareils: PropsAppareils = {
  espace: "enseignant",
  utilisateur: { nom: "Mélanie Gagnon", initiales: "MG" },
  sessions: [
    { id: "1", nom: "Chrome sur Windows, Québec", ici: true, vue: "" },
    { id: "2", nom: "Safari sur iPad, Québec", ici: false, vue: "hier à 16 h 20" },
  ],
  essais: [
    { id: "1", moment: "Aujourd'hui, 8 h 02", detail: "Chrome, Québec", raison: "reussi", reussi: true },
    { id: "2", moment: "Hier, 23 h 41", detail: "Firefox, Toronto", raison: "jeton_expire", reussi: false },
  ],
};
