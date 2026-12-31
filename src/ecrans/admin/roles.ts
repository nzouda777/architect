// La seule table des rôles de l'administration. Les pages, les actions, le menu et les données envoyées au navigateur la lisent.
// Elle suit les règles de la base (`app.equipe(…)`) : la base refait le contrôle ligne par ligne.
import type { EntreeAdministration } from "@/ui";

export type Role = "administration" | "relecture" | "support" | "finance";
export const ROLES = ["administration", "relecture", "support", "finance"] as const satisfies readonly Role[];

export const ROLES_PAR_ECRAN = {
  Admin: ROLES,
  AdminUsers: ["administration", "support"],
  AdmFiche: ["administration", "support"],
  AdminEcoles: ["administration", "support", "finance"],
  AdmEcole: ["administration", "support", "finance"],
  AdminJeux: ["administration"],
  AdmModele: ["administration"],
  AdminContenus: ["administration", "relecture"],
  AdmRelecture: ["administration", "relecture"],
  AdminIA: ["administration", "relecture"],
  AdminIAAjout: ["administration", "relecture"],
  AdminIATypes: ["administration"],
  AdminIAReglages: ["administration"],
  AdminTournois: ["administration"],
  AdmTournoi: ["administration"],
  AdmScores: ["administration"],
  AdminPaiements: ["administration", "support", "finance"],
  AdmPaiement: ["administration", "support", "finance"],
  AdmRembourse: ["administration", "finance"],
  AdmSupport: ["administration", "support"],
  AdmAnnonces: ["administration"],
  AdmEquipe: ["administration"],
  AdminJournal: ["administration"],
} as const satisfies Record<EntreeAdministration | "AdmFiche" | "AdmEcole" | "AdmPaiement" | "AdmRembourse" | "AdmRelecture" | "AdmModele" | "AdmTournoi" | "AdmScores" | "AdminIAAjout" | "AdminIATypes" | "AdminIAReglages", readonly Role[]>;
export type EcranAdmin = keyof typeof ROLES_PAR_ECRAN;

/** Gestes réservés à certains rôles, à l'intérieur d'un écran que d'autres peuvent lire. */
export const ROLES_PAR_GESTE = {
  envoyerLien: ["administration", "support"],
  ouvrirDossier: ["administration", "support"],
  suspendre: ["administration"],
  offrirAbonnement: ["administration"],
  relancerEcole: ["administration", "support"],
  noterAppel: ["administration", "support"],
  // La finance peut écrire une licence, mais pas `school_followups` : la trace du geste manquerait.
  prolonger: ["administration"],
  envoyerFacture: ["administration", "finance"],
  rembourser: ["administration", "finance"],
  noterVirement: ["administration", "finance"],
  relireContenu: ["administration", "relecture"],
  reglerModele: ["administration"],
  creerTournoi: ["administration"],
  verifierScore: ["administration"],
  repondreSupport: ["administration", "support"],
  programmerAnnonce: ["administration"],
  reglerIA: ["administration"],
} as const satisfies Record<string, readonly Role[]>;
export type GesteAdmin = keyof typeof ROLES_PAR_GESTE;

const un = (roles: readonly Role[], permis: readonly Role[]) => roles.some((r) => permis.includes(r));
export const peutVoir = (roles: readonly Role[], ecran: EcranAdmin): boolean => un(roles, ROLES_PAR_ECRAN[ecran]);
export const peutFaire = (roles: readonly Role[], geste: GesteAdmin): boolean => un(roles, ROLES_PAR_GESTE[geste]);

const MENU = ["Admin", "AdminUsers", "AdminEcoles", "AdminJeux", "AdminContenus", "AdminIA", "AdminTournois", "AdminPaiements", "AdmSupport", "AdmAnnonces", "AdmEquipe", "AdminJournal"] as const satisfies readonly EntreeAdministration[];
/** Entrées du menu que ces rôles peuvent ouvrir. */
export const menuPour = (roles: readonly Role[]): EntreeAdministration[] => MENU.filter((e) => peutVoir(roles, e));

/** Ce que montre AdmEquipe pour chaque rôle : paiements, élèves, moteur IA. */
export const DROITS = {
  administration: { paiements: "oui", eleves: "oui", ia: "oui" },
  relecture: { paiements: "non", eleves: "non", ia: "relire" },
  support: { paiements: "lire", eleves: "sansNotes", ia: "non" },
  finance: { paiements: "oui", eleves: "non", ia: "non" },
} as const satisfies Record<Role, { paiements: string; eleves: string; ia: string }>;
