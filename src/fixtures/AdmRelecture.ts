import type { ComponentProps } from "react";
import type { AdmRelecture as Ecran } from "@/ecrans/admin/AdmRelecture/AdmRelecture";
import { cheminJeu } from "@/ecrans/eleve/jeux";
import { ADMINISTRATRICE } from "./Admin";

// Contenu inventé, repris de la maquette.
export const AdmRelecture: ComponentProps<typeof Ecran> = {
  utilisateur: ADMINISTRATRICE,
  id: "exemple",
  titre: "Les mots de la forêt",
  partage: "Partagé par Julie B., 4e année, français",
  but: null,
  mots: true,
  nombre: 12,
  annee: 4,
  lignes: [
    { un: "MELEZE", deux: "Je perds mes aiguilles en automne" },
    { un: "ORIGNAL", deux: "Je porte un grand panache" },
    { un: "MOUSSE", deux: "Je suis vert" },
  ],
  jouer: cheminJeu("mots"),
  vu: "2026-12-26T15:00:00.000Z",
  signalements: [],
  sienne: false,
  publie: false,
  decide: null,
  depart: { avis: ["exact", "exact", "vague"], controles: true, commentaire: "L'indice de « mousse » peut être plus précis." },
};
