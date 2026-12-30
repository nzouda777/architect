"use server";

import { z } from "zod";
import { definirAction, versPage } from "@/server/acces/cadre";
import { verifierCourriel } from "@/server/securite/courriel";
import { alerteExiste, debloquer, nettoyerDomaine, reglerCourriel, reglerDomaine, retirerDomaine, tentativeExiste, traiterAlerte } from "@/server/securite/equipe";

// Sécurité, côté équipe : AdmSecurite et AdmDomaines. Rôle « administration » seulement ; chaque geste est écrit au journal.

const administration = { genre: "equipe", roles: ["administration"] } as const;
const JOURNAL = "/admin/journal/connexions";
const DOMAINES = "/admin/journal/domaines";
const domaine = z.string().max(260).transform((v, c) => {
  const d = nettoyerDomaine(v);
  if (!d) c.addIssue({ code: "custom", message: "domaine" });
  return d ?? z.NEVER;
});

export const reglerAlerte = definirAction({
  nom: "admin.reglerAlerte",
  acces: administration,
  entree: z.object({ alerte: z.uuid(), choix: z.enum(["bloquer", "ecole", "classer"]) }),
  ligne: { champ: "alerte", droit: (tx, id) => alerteExiste(tx, id) },
  ecrans: true,
  operation: async ({ tx, entree, qui }) => {
    const r = await traiterAlerte(tx, qui.userId, entree.alerte, entree.choix);
    return r.etat === "ecole_connue" ? r : versPage(JOURNAL);
  },
  journal: ({ entree }, r) => ("etat" in r ? null : { action: `alerte_${entree.choix}`, cible: { genre: "alerte", id: entree.alerte } }),
});

export const debloquerCompte = definirAction({
  nom: "admin.debloquerCompte",
  acces: administration,
  entree: z.object({ tentative: z.uuid() }),
  ligne: { champ: "tentative", droit: (tx, id) => tentativeExiste(tx, id) },
  ecrans: true,
  operation: async ({ tx, entree }) => {
    await debloquer(tx, entree.tentative);
    return { etat: "debloque" as const };
  },
  journal: ({ entree }) => ({ action: "compte_debloque", cible: { genre: "tentative", id: entree.tentative } }),
});

export const changerDomaine = definirAction({
  nom: "admin.changerDomaine",
  acces: administration,
  entree: z.object({ domaine, regle: z.enum(["refuse", "autorise"]) }),
  ecrans: true,
  operation: async ({ tx, entree, qui }) => {
    await reglerDomaine(tx, qui.userId, entree.domaine, entree.regle);
    return versPage(DOMAINES);
  },
  journal: ({ entree }) => ({ action: `domaine_${entree.regle}`, apres: { domaine: entree.domaine } }),
});

export const oterDomaine = definirAction({
  nom: "admin.oterDomaine",
  acces: administration,
  entree: z.object({ domaine }),
  ecrans: true,
  operation: async ({ tx, entree }) => {
    await retirerDomaine(tx, entree.domaine);
    return versPage(DOMAINES);
  },
  journal: ({ entree }) => ({ action: "domaine_retire", avant: { domaine: entree.domaine } }),
});

export const changerRegle = definirAction({
  nom: "admin.changerRegle",
  acces: administration,
  entree: z.object({ regle: z.enum(["temporaires", "sansServeur", "etiquettes"]), actif: z.boolean() }),
  operation: async ({ tx, entree, qui }) => {
    await reglerCourriel(tx, qui.userId, entree.regle, entree.actif);
    return { actif: entree.actif };
  },
  journal: ({ entree }) => ({ action: "regle_courriel_modifiee", avant: { [entree.regle]: !entree.actif }, apres: { [entree.regle]: entree.actif } }),
});

/** Le même contrôle qu'à l'inscription. Rien n'est gardé. */
export const testerAdresse = definirAction({
  nom: "admin.testerAdresse",
  acces: administration,
  entree: z.object({ courriel: z.string().max(320) }),
  limite: { action: "recherche", cles: ({ qui }) => ({ session: qui.sessionId }) },
  operation: async ({ entree }) => {
    const v = await verifierCourriel(entree.courriel);
    return { resultat: v.accepte ? ("acceptee" as const) : v.raison };
  },
});
