import { coursDe, EAU, tacheDe, validee } from "../base/ia-aide";
import type { Monde } from "../base/monde";
import type { Cas, CasDuLot } from "./types";

const liste = "Ne liste que ses propres cours. Un cours demandé par l'adresse est contrôlé par la lecture : tests/base/ia.test.ts";
const depot = { titre: "Les états de l'eau", texte: EAU, matiere: "sciences", annee: 4 };
/** Un vrai texte sans rien dedans : le type est lu sur le contenu, un refus propre est une réponse. */
const fichier: Cas = { methode: "POST", valide: () => ({ contenu: Buffer.from("bonjour").toString("base64") }), sansObjet: "Rend le texte du fichier reçu. Rien n'est enregistré" };
const lignes = { lignes: [] };
type Qui = "anne" | "bruno" | "admin" | "relecture";
/** Les mêmes attaques pour l'enseignant et pour l'équipe : un collègue du même rôle n'y touche pas. */
const paire = (de: Qui, autre: Qui) => {
  const cours = (plus = {}): Cas => ({ valide: async (m: Monde) => ({ cours: await coursDe(m[de]), ...plus }), autre: async (m: Monde) => ({ cours: await coursDe(m[autre]), ...plus }) });
  const tache = (plus = {}): Cas => ({ valide: async (m: Monde) => ({ tache: (await tacheDe(m[de])).tache, ...plus }), autre: async (m: Monde) => ({ tache: (await tacheDe(m[autre])).tache, ...plus }) });
  return { cours, tache };
};
const p = paire("anne", "bruno");
const e = paire("admin", "relecture");

export const cas: CasDuLot = {
  "ia.CoursIA": { valide: () => ({}), sansObjet: liste },
  "ia.CoursIAAjout": { valide: () => ({}), sansObjet: "Formulaire vide" },
  "ia.StudioIA": { valide: () => ({}), sansObjet: liste },
  "ia.lireFichier": fichier,
  "ia.deposer": { valide: () => depot, sansObjet: "Crée un cours à soi" },
  "ia.reanalyser": p.cours(),
  "ia.suivre": p.cours(),
  "ia.effacer": p.cours(),
  "ia.notions": p.cours({ notions: [] }),
  "ia.preparer": p.cours({ type: "mots" }),
  "ia.corriger": p.tache(lignes),
  "ia.autreLigne": p.tache(),
  "ia.valider": p.tache(),
  "ia.devalider": { valide: async (m) => ({ tache: (await validee(m.anne)).tache }), autre: async (m) => ({ tache: (await validee(m.bruno)).tache }) },

  "admin.AdminIA": { valide: () => ({}), sansObjet: "Liste de l'équipe" },
  "admin.AdminIAAjout": { valide: () => ({}), sansObjet: "Formulaire vide" },
  "admin.AdminIATypes": { valide: () => ({}), sansObjet: "Réglages de l'équipe" },
  "admin.AdminIAReglages": { valide: () => ({}), sansObjet: "Réglages de l'équipe" },
  "admin.iaLireFichier": fichier,
  "admin.iaDeposer": { valide: () => depot, sansObjet: "Crée un cours à soi" },
  "admin.iaReanalyser": e.cours(),
  "admin.iaSuivre": e.cours(),
  "admin.iaEffacer": e.cours(),
  "admin.iaPreparer": e.cours({ type: "mots" }),
  "admin.iaCorriger": e.tache(lignes),
  "admin.iaAutreLigne": e.tache(),
  "admin.iaValider": e.tache(),
  "admin.iaDevalider": { valide: async (m) => ({ tache: (await validee(m.admin)).tache }), autre: async (m) => ({ tache: (await validee(m.relecture)).tache }) },
  // Le cours d'un enseignant se lit, il ne se touche pas.
  "admin.iaEnvoyer": { valide: async (m) => ({ cours: (await validee(m.admin)).cours }), autre: async (m) => ({ cours: (await validee(m.anne)).cours }) },
  "admin.iaOffrirType": { valide: () => ({ type: "mots", offert: true }), autre: () => ({ type: "inconnu", offert: true }) },
  "admin.iaRegler": { valide: () => ({ liberte: "fidele", programme: "QC", quotaGratuit: 5, quotaPro: 60, alerte: 80, budgetCents: 5000, photos: true }), sansObjet: "Réglages de la plateforme" },
};
