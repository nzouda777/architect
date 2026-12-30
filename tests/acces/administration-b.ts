import { uuidV7 } from "@/server/db/uuid";
import { annonce, contenu, demande, inscription, jeuPret, versionRetiree } from "../base/equipe-b";
import type { CasDuLot } from "./types";

const motif = "Vérification du cas";
const controles = { faits: true, niveau: true, droits: true, eleves: true };
const reglages = { lettres: "3 à 6", mots: 10, diagonales: false, indice: true, voix: true };
const dates = { du: "1 janvier 2030", au: "3 janvier 2030" };

export const cas: CasDuLot = {
  "admin.AdminContenus": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdminJeux": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdminTournois": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdmRelecture": { valide: async (m) => ({ id: (await contenu(m)).id }), autre: () => ({ id: uuidV7() }) },
  "admin.relireContenu": {
    valide: async (m) => {
      const c = await contenu(m);
      return { contenu: c.id, decision: "publie", controles, avis: {}, commentaire: "", vu: c.vu };
    },
    autre: () => ({ contenu: uuidV7(), decision: "publie", controles, avis: {}, commentaire: "", vu: new Date().toISOString() }),
  },
  "admin.AdmModele": { valide: () => ({ id: "mots" }), autre: () => ({ id: "inconnu" }) },
  "admin.reglerModele": { valide: () => ({ modele: "mots", mode: "brouillon", ...reglages }), autre: () => ({ modele: "inconnu", mode: "brouillon", ...reglages }) },
  "admin.revenirVersion": { valide: async () => ({ modele: "mots", version: await versionRetiree() }), autre: async () => ({ modele: "inconnu", version: await versionRetiree() }) },
  "admin.basculerModele": { valide: () => ({ modele: "mots", vers: "actif", motif }), autre: () => ({ modele: "inconnu", vers: "actif", motif }) },
  "admin.AdmTournoi": { valide: () => ({}), sansObjet: "Formulaire vide, avec les jeux d'Architect" },
  "admin.creerTournoi": { valide: async (m) => ({ nom: "Tournoi du cas", annee: "4", jeu: await jeuPret(m, { de: null }), debut: "7 janvier 2030", finale: "31 janvier 2030", recompense: "badge" }), sansObjet: "Crée un tournoi public, ne vise aucune ligne" },
  // « autre » : un tournoi de classe appartient à son enseignant.
  "admin.AdmScores": { valide: async (m) => ({ id: (await inscription(m)).tournoi }), autre: async (m) => ({ id: (await inscription(m, { classe: m.classeA })).tournoi }) },
  "admin.verifierScore": { valide: async (m) => ({ inscription: (await inscription(m)).id, decision: "valide", vu: "a_verifier", motif }), autre: async (m) => ({ inscription: (await inscription(m, { classe: m.classeA })).id, decision: "valide", vu: "a_verifier", motif }) },
  "admin.AdmSupport": { valide: () => ({}), sansObjet: "Demandes de l'équipe. Un identifiant inconnu ouvre la première" },
  "admin.repondreSupport": { valide: async (m) => ({ demande: await demande(m), texte: "Bonjour, c'est réglé." }), autre: () => ({ demande: uuidV7(), texte: "Bonjour" }) },
  "admin.changerDemande": { valide: async (m) => ({ demande: await demande(m), vers: "clos" }), autre: () => ({ demande: uuidV7(), vers: "clos" }) },
  "admin.AdmAnnonces": { valide: () => ({}), sansObjet: "Annonces de l'équipe" },
  "admin.programmerAnnonce": { valide: () => ({ message: "Pause d'entretien", publics: ["parents"], commerciale: false, ...dates }), sansObjet: "Crée une annonce, ne vise aucune ligne" },
  "admin.retirerAnnonce": { valide: async (m) => ({ annonce: await annonce(m) }), autre: () => ({ annonce: uuidV7() }) },
};
