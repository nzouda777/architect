import "server-only";
import { modeLocal } from "@/server/securite/env";

/** Le rythme d'une tâche qui écrit à beaucoup de monde : prudent en ligne, où le service d'envoi refuse les rafales. À relever avec la limite réelle du compte. */
export const cadenceCourrier = (): { taille: number; pause: number } => (modeLocal() ? { taille: 10, pause: 0 } : { taille: 2, pause: 1_000 });
export const attendre = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

/** Par paquets. `pause` : durée minimale d'un paquet, en millisecondes. */
export async function parPaquets<T>(l: readonly T[], taille: number, faire: (x: T) => Promise<unknown>, pause = 0): Promise<void> {
  for (let i = 0; i < l.length; i += taille) {
    const debut = performance.now();
    await Promise.all(l.slice(i, i + taille).map(faire));
    if (i + taille < l.length) await attendre(pause - (performance.now() - debut));
  }
}
