import "server-only";
import { ROUTES } from "@/routes";

export type Espace = "enseignant" | "famille" | "ecole";
export const ESPACES = ["enseignant", "famille", "ecole"] as const;

const MOTIFS = Object.values(ROUTES).map((r) => new RegExp(`^${r.split("/").map((s) => (s.startsWith("[") ? "[A-Za-z0-9_-]{1,80}" : s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("/")}$`));

/**
 * Où aller après la connexion : un chemin de l'application, tel qu'écrit dans `src/routes.ts`, sinon rien.
 * Aucune adresse complète, aucun paramètre, aucun caractère encodé : `//pirate.ca`, `/\pirate.ca` et `/%2F/` ne passent pas.
 */
export function cheminInterne(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 200 || !/^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*)?$/.test(v)) return null;
  return v === CHEMINS.motDePasse || MOTIFS.some((m) => m.test(v)) ? v : null;
}

export const ACCUEILS: Record<Espace, string> = { enseignant: "/enseignant", famille: "/famille", ecole: "/ecole" };
export const CHEMINS = {
  connexion: "/connexion",
  /** Entrée de l'équipe, sans choix de profil. */
  equipe: "/magicboard",
  code: "/connexion/code",
  motDePasse: "/connexion/mot-de-passe",
  lienEnvoye: "/connexion/lien-envoye",
  entrer: "/connexion/entrer",
  choixEspace: "/connexion/espace",
  pause: "/connexion/pause",
  sessionFermee: "/connexion/session-fermee",
  refus: "/acces-refuse",
  verification: "/admin/verification",
  admin: "/admin",
  classe: "/classe",
  image: "/classe/image",
  eleve: "/eleve",
  inscription: "/inscription",
  inscriptionParent: "/inscription/parent",
} as const;

/** L'espace d'un chemin privé, pour ne jamais envoyer quelqu'un vers une porte fermée. */
export function espaceDuChemin(chemin: string): Espace | "admin" | "eleve" | null {
  const premier = chemin.split("/")[1];
  return premier === "enseignant" || premier === "famille" || premier === "ecole" || premier === "admin" || premier === "eleve" ? premier : null;
}

/** Après une connexion réussie. `voulu` et `suite` sont des souhaits : les droits décident. */
export function destination(qui: { espaces: readonly Espace[]; roles: readonly string[]; double: boolean }, voulu?: Espace | null, suite?: string | null): string {
  const chemin = cheminInterne(suite);
  const cible = chemin ? espaceDuChemin(chemin) : null;
  if (qui.roles.length && !qui.double) return chemin && cible === "admin" && chemin !== CHEMINS.verification ? `${CHEMINS.verification}?suite=${encodeURIComponent(chemin)}` : CHEMINS.verification;
  if (chemin && cible !== "eleve" && (cible === null || (cible === "admin" ? qui.roles.length > 0 : qui.espaces.includes(cible)))) return chemin;
  if (voulu && qui.espaces.includes(voulu)) return ACCUEILS[voulu];
  if (qui.roles.length && qui.espaces.length === 0) return CHEMINS.admin;
  if (qui.espaces.length === 1 && !qui.roles.length) return ACCUEILS[qui.espaces[0]!];
  return CHEMINS.choixEspace;
}
