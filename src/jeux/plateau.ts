import type { Coequipier } from "./equipe";
import type { Message, Retour } from "./moteur";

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
  /** Fait parler le guide pour un geste qui reste dans la page, jusqu'à la prochaine réponse du serveur. */
  dire: (message: Message) => void;
  /** Bonne réponse montrée jusqu'à « Continuer ». Seulement pour un jeu marqué `tenir` dans `plateaux.ts`. */
  tenu: boolean;
  continuer: () => void;
  /** Jeu d'Architect : phrases des maquettes. */
  architect: boolean;
  titre: string;
  /** En équipe : mes camarades, qui est là, et ce que chacun a ouvert. */
  equipe?: readonly Coequipier[];
  /** État de départ propre au plateau, pour /ref et les reprises. */
  depart?: unknown;
}
/** Ce que toute vue d'un jeu de l'archipel du savoir contient : les étapes de l'en-tête. */
export interface Etapes {
  fait: number;
  total: number;
}
