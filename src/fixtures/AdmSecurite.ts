import type { LigneTentative, PropsAdmSecurite } from "@/ecrans/admin/AdmSecurite/AdmSecurite";
import { ADMINISTRATRICE } from "./Admin";

const l = (id: string, moment: string, compte: string, espace: LigneTentative["espace"], lieu: string | null, prefixe: string, raison: LigneTentative["raison"], sorte: LigneTentative["sorte"]): LigneTentative => ({ id, moment, compte, espace, lieu, prefixe, raison, sorte });
const LIGNES = [
  l("1", "22 h 58", "m•••@erables.ca", "enseignant", "Québec", "198.51.100.x", "reussi", "reussi"),
  l("2", "22 h 51", "j•••@exemple.ca", "famille", "Lyon", "203.0.113.x", "jeton_utilise", "echec"),
  l("3", "22 h 47", "FORET-28, 3 essais", "eleve", "Québec", "198.51.100.x", "image_fausse", "echec"),
  l("4", "22 h 40", "c•••@architect.ca", "admin", "Montréal", "192.0.2.x", "2fa_faux", "bloque"),
  l("5", "22 h 31", "x•••@yopmail.com", "famille", null, "203.0.113.x", "domaine_refuse", "bloque"),
];
export const AdmSecurite: PropsAdmSecurite = {
  utilisateur: ADMINISTRATRICE,
  resume: { reussies: "1 284", echecs: "37", part: "2,8 %", bloques: "2", temporaires: "11" },
  alertes: [{ id: "1", genre: "reseau_plusieurs_comptes", prefixe: "203.0.113.x", essais: 14, comptes: 9, minutes: 3 }],
  lignes: { toutes: LIGNES, echecs: LIGNES.filter((x) => x.sorte === "echec"), bloquees: LIGNES.filter((x) => x.sorte === "bloque") },
  exemple: true,
};
