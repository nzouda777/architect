import type { DonneesRembourse } from "@/ecrans/admin/AdmRembourse/AdmRembourse";
import type { PropsCadre } from "@/ecrans/admin/types";
import { ADMINISTRATRICE } from "./Admin";

export const AdmRembourse: PropsCadre & DonneesRembourse = { utilisateur: ADMINISTRATRICE, montant: "8,04 $", client: "Nadia Keïta", fin: "4242", etat: "transmis" };
