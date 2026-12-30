import type { Retour } from "./moteur";

/** Ce que reçoit le plateau de chaque jeu. Il montre `vue`, envoie des gestes, et ne corrige rien. */
export interface PropsPlateau {
  /** La `vue` rendue par les règles de ce jeu. Chaque plateau en connaît la forme. */
  vue: unknown;
  /** La correction du dernier geste. */
  retour: Retour | null;
  /** Le dernier geste envoyé. */
  geste: Record<string, unknown> | null;
  /** Un geste est en route : les boutons restent là, mais n'envoient rien de plus. */
  occupe: boolean;
  /** `file` : garde un geste fait pendant l'envoi du précédent, au lieu de l'oublier. */
  envoyer: (geste: Record<string, unknown>, o?: { file?: boolean }) => void;
  /** Bonne réponse montrée jusqu'à « Continuer ». Seulement pour un jeu marqué `tenir` dans `plateaux.ts`. */
  tenu: boolean;
  continuer: () => void;
  /** Jeu d'Architect : phrases des maquettes. */
  architect: boolean;
  /** État de départ propre au plateau, pour /ref et les reprises. */
  depart?: unknown;
}
