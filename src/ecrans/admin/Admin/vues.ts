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

export type Statut = "bon" | "attente" | "alerte";
export type Rangee = { id: string; cellules: { texte: string; statut?: Statut }[] };

/** Données d'une vue. Les titres, colonnes et noms des chiffres sont dans src/messages, sous admin.Admin.vues. */
export type Contenu = { chiffres: { valeur: string; detail: string }[]; rangees: Rangee[] };

export type Accueil = {
  graphique: { description: string; sommet: string };
  aTraiter: { nombre: string; titre: string; detail: string; vue: Vue; ton: "jaune" | "saumon" | "ciel" }[];
  parcours: { nom: string; nombre: number }[];
  services: { nom: string; etat: string; enService: boolean }[];
};
