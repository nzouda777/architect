import type { PropsAdmEquipe } from "@/ecrans/admin/AdmEquipe/AdmEquipe";
import { ADMINISTRATRICE } from "./Admin";

export const AdmEquipe: PropsAdmEquipe = {
  utilisateur: ADMINISTRATRICE,
  membres: [
    { id: "1", nom: "Camille Tremblay", roles: ["administration"], double: true, moi: true },
    { id: "2", nom: "Émilie Nguyen", roles: ["relecture"], double: true, moi: false },
    { id: "3", nom: "Olivier Morin", roles: ["support"], double: true, moi: false },
  ],
  invitations: [],
  maquette: { 1: "Administratrice", 2: "Relectrice" },
};
