"use server";

import { ROLES_PAR_ECRAN, ROLES_PAR_GESTE } from "@/ecrans/admin/roles";
import { definirAction, type Qui } from "@/server/acces/cadre";
import { existe } from "@/server/admin/commun";
import { maTache, monCours } from "@/server/ia/acteur";
import { offrirType, reglerIA } from "@/server/ia/administration";
import { ENTREES, geste } from "@/server/ia/gestes";
import type { Tx } from "@/server/db";
import { z } from "zod";
import { TYPES } from "@/ecrans/ia/contrats";

// Actions du moteur IA. Les mêmes gestes deux fois : pour l'enseignant sur ses cours, pour l'équipe sur les siens.
// Aucune n'accepte un contenu de jeu tout fait : seulement un cours à lire, ou des corrections de lignes déjà en base.

const prof = { genre: "adulte", espace: "enseignant" } as const;
const equipe = { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminIA } as const;
const surCours = { champ: "cours", droit: monCours };
const surTache = { champ: "tache", droit: maTache };
/** Dix demandes par heure et par compte (docs/securite.md). Le quota et le budget passent après. */
const generation = { action: "ia.generation", cles: ({ qui }: { qui: { userId: string } }) => ({ compte: qui.userId }) } as const;
type C = { tx: Tx; qui: Pick<Qui<typeof prof>, "userId">; ensuite: (f: () => Promise<void>) => void };
const moi = ({ tx, qui, ensuite }: C) => ({ tx, a: { userId: qui.userId, equipe: false }, ensuite });
const nous = ({ tx, qui, ensuite }: C) => ({ tx, a: { userId: qui.userId, equipe: true }, ensuite });
const signe = (id: string) => ({ action: "ia_jeu_valide", cible: { genre: "tache_ia", id } });

// ---------------------------------------------------------------- Enseignant

export const deposerCours = definirAction({ nom: "ia.deposer", acces: prof, limite: generation, entree: ENTREES.deposer, operation: (c) => geste.deposer(moi(c), c.entree) });
export const reanalyserCours = definirAction({ nom: "ia.reanalyser", acces: prof, ligne: surCours, limite: generation, entree: ENTREES.cours, operation: (c) => geste.reanalyser(moi(c), c.entree) });
export const suivreCours = definirAction({ nom: "ia.suivre", acces: prof, ligne: surCours, entree: ENTREES.cours, operation: (c) => geste.suivre(moi(c), c.entree) });
export const effacerCours = definirAction({ nom: "ia.effacer", acces: prof, ligne: surCours, entree: ENTREES.cours, operation: (c) => geste.effacer(moi(c), c.entree) });
export const garderNotions = definirAction({ nom: "ia.notions", acces: prof, ligne: surCours, entree: ENTREES.notions, operation: (c) => geste.notions(moi(c), c.entree) });
export const preparerJeu = definirAction({ nom: "ia.preparer", acces: prof, ligne: surCours, limite: generation, entree: ENTREES.preparer, operation: (c) => geste.preparer(moi(c), c.entree) });
export const corrigerLignes = definirAction({ nom: "ia.corriger", acces: prof, ligne: surTache, entree: ENTREES.corriger, operation: (c) => geste.corriger(moi(c), c.entree) });
export const autreLigne = definirAction({ nom: "ia.autreLigne", acces: prof, ligne: surTache, entree: ENTREES.tache, operation: (c) => geste.autre(moi(c), c.entree) });
/** La seule porte vers un jeu : une personne a relu. Le journal garde qui. */
export const validerJeu = definirAction({ nom: "ia.valider", acces: prof, ligne: surTache, entree: ENTREES.tache, operation: (c) => geste.valider(moi(c), c.entree), journal: ({ entree }, r) => (r.etat === "valide" ? signe(entree.tache) : null) });
export const devaliderJeu = definirAction({ nom: "ia.devalider", acces: prof, ligne: surTache, entree: ENTREES.tache, operation: (c) => geste.devalider(moi(c), c.entree) });

// ---------------------------------------------------------------- Équipe

export const deposerCoursEquipe = definirAction({ nom: "admin.iaDeposer", acces: equipe, limite: generation, entree: ENTREES.deposer, operation: (c) => geste.deposer(nous(c), c.entree) });
export const reanalyserCoursEquipe = definirAction({ nom: "admin.iaReanalyser", acces: equipe, ligne: surCours, limite: generation, entree: ENTREES.cours, operation: (c) => geste.reanalyser(nous(c), c.entree) });
export const suivreCoursEquipe = definirAction({ nom: "admin.iaSuivre", acces: equipe, ligne: surCours, entree: ENTREES.cours, operation: (c) => geste.suivre(nous(c), c.entree) });
export const effacerCoursEquipe = definirAction({ nom: "admin.iaEffacer", acces: equipe, ligne: surCours, entree: ENTREES.cours, operation: (c) => geste.effacer(nous(c), c.entree) });
export const preparerJeuEquipe = definirAction({ nom: "admin.iaPreparer", acces: equipe, ligne: surCours, limite: generation, entree: ENTREES.preparer, operation: (c) => geste.preparer(nous(c), c.entree) });
export const corrigerLignesEquipe = definirAction({ nom: "admin.iaCorriger", acces: equipe, ligne: surTache, entree: ENTREES.corriger, operation: (c) => geste.corriger(nous(c), c.entree) });
export const autreLigneEquipe = definirAction({ nom: "admin.iaAutreLigne", acces: equipe, ligne: surTache, entree: ENTREES.tache, operation: (c) => geste.autre(nous(c), c.entree) });
export const validerJeuEquipe = definirAction({ nom: "admin.iaValider", acces: equipe, ligne: surTache, entree: ENTREES.tache, operation: (c) => geste.valider(nous(c), c.entree), journal: ({ entree }, r) => (r.etat === "valide" ? signe(entree.tache) : null) });
export const devaliderJeuEquipe = definirAction({ nom: "admin.iaDevalider", acces: equipe, ligne: surTache, entree: ENTREES.tache, operation: (c) => geste.devalider(nous(c), c.entree) });
/** Vers « À valider » : une autre personne de l'équipe décide de publier. */
export const envoyerCoursEquipe = definirAction({
  nom: "admin.iaEnvoyer",
  acces: equipe,
  ligne: surCours,
  entree: ENTREES.cours,
  operation: (c) => geste.envoyer(nous(c), c.entree),
  journal: ({ entree }, r) => (r.etat === "envoye" ? { action: "ia_envoi_relecture", cible: { genre: "cours", id: entree.cours }, apres: { jeux: r.nombre } } : null),
});

// ---------------------------------------------------------------- Réglages

export const offrirTypeJeu = definirAction({
  nom: "admin.iaOffrirType",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.reglerIA },
  ligne: { champ: "type", cle: "slug", droit: existe.modele },
  entree: z.object({ type: z.enum(TYPES), offert: z.boolean() }),
  operation: ({ tx, entree }) => offrirType(tx, entree.type, entree.offert),
  // La cible du journal est un UUID : la clé du type est écrite après.
  journal: ({ entree }) => ({ action: "ia_type", apres: { modele: entree.type, offert: entree.offert } }),
});
export const reglerMoteur = definirAction({
  nom: "admin.iaRegler",
  acces: { genre: "equipe", roles: ROLES_PAR_GESTE.reglerIA },
  entree: ENTREES.reglages,
  operation: ({ tx, qui, entree }) => reglerIA(tx, qui, entree),
  journal: ({ entree }, r) => ({ action: "ia_reglages", avant: { ...r.avant }, apres: { ...entree } }),
});
