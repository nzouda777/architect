import { route } from "@/routes";
import type { NomIcone } from "@/ui";

export const VUES = ["home", "users", "schools", "games", "review", "ai", "chal", "pay", "log"] as const;
export type Vue = (typeof VUES)[number];

/** Adresse et icône de chaque vue. Une vue est un écran : AdminUsers, AdminEcoles… */
export const ENTREES = {
  home: { ecran: "Admin", icone: "tableauDeBord" },
  users: { ecran: "AdminUsers", icone: "groupe" },
  schools: { ecran: "AdminEcoles", icone: "ecoleDrapeau" },
  games: { ecran: "AdminJeux", icone: "manette" },
  review: { ecran: "AdminContenus", icone: "caseCochee" },
  ai: { ecran: "AdminIA", icone: "etincelle" },
  chal: { ecran: "AdminTournois", icone: "trophee" },
  pay: { ecran: "AdminPaiements", icone: "carteBancaire" },
  log: { ecran: "AdminJournal", icone: "bouclier" },
} as const satisfies Record<Vue, { ecran: string; icone: NomIcone }>;

/** Les scores d'un tournoi. Écran absent des maquettes : voir docs/decisions.md. */
export const cheminScores = (tournoi: string): string => `${route("AdminTournois")}/${tournoi}`;

export type Statut = "bon" | "attente" | "alerte";
export type Rangee = {
  id: string;
  cellules: { texte: string; statut?: Statut }[];
  /** Vrai écran : le nom du lien vers la fiche, où le geste se fait avec son motif. */
  action?: string;
  /** Recherche dans tout : la liste d'où vient la ligne. */
  vue?: Vue;
};

/** Données d'une vue. Un chiffre `null` n'est pas ouvert à ce rôle. Les titres, colonnes et noms des chiffres sont dans src/messages, sous admin.Admin.vues. */
export type Contenu = { chiffres: ({ valeur: string; detail: string } | null)[]; rangees: Rangee[] };

export type Trace = {
  graduations: { y: number; texte: string }[];
  jours: { x: number; texte: string }[];
  ligne: string;
  avant: string;
  sommet: { x: number; y: number } | null;
};

export type Accueil = {
  /** `trace` absent : la courbe de la maquette. `null` : aucune partie mesurée ce mois-ci. */
  graphique: { description: string; sommet: string; trace?: Trace | null };
  aTraiter: { nombre: string; titre: string; detail: string; vue: Vue; ton: "jaune" | "saumon" | "ciel" }[];
  parcours: { nom: string; nombre: number }[];
  /** La phrase sous le titre du parcours. Absente : celle de la maquette. */
  perte?: string;
  services: { nom: string; etat: string; enService: boolean }[];
};

/** Une fonction fermée parce que des variables du serveur manquent ou sont fausses. */
export interface ReglageManquant {
  effet: "adresse" | "connexion" | "courriels" | "taches" | "paiement" | "google" | "microsoft" | "ia" | "essai";
  texte: string;
  noms: string[];
}
