import type { ReactNode } from "react";

/**
 * Nom de l'écran, puis fonction qui charge le composant réel et ses données d'exemple.
 * Les `import()` restent dans la fonction : seul l'écran demandé est chargé.
 */
export type Registre = Record<string, () => Promise<ReactNode>>;
