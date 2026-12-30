import type { PORTEES_ACCORD } from "../schema";

type Portee = (typeof PORTEES_ACCORD)[number];
export interface VersionAccord {
  version: number;
  /** Jour de publication, midi à Québec. */
  publieLe: string;
  textes: Record<Portee, string>;
}
/**
 * Les textes que le parent signe : ceux de CptAccord, « Titre. Détail ». `{classe}` devient « la classe 4e A », ou « sa classe » (`src/server/acces/textes-accord.ts`).
 * Une version publiée ne change JAMAIS, pas même une virgule : des parents l'ont signée. Pour un nouveau texte, ajoutez une version au bout de la liste.
 * `pnpm db:migrate` s'arrête si un texte publié a bougé, et `tests/base/socle.test.ts` garde une empreinte de chacun.
 */
export const VERSIONS_ACCORD: readonly VersionAccord[] = [
  {
    version: 1,
    publieLe: "2026-12-01",
    textes: {
      compte: "Créer son compte. Prénom, classe, réponses aux jeux et progrès",
      tournois: "Jouer dans les tournois. Sous un pseudo, avec sa ligue seulement",
      partage: "Partager ses progrès avec son enseignante. Uniquement pour {classe}",
    },
  },
];
