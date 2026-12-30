import "server-only";

/** Par paquets : le service d'envoi limite le nombre de courriels par seconde. */
export async function parPaquets<T>(l: readonly T[], taille: number, faire: (x: T) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < l.length; i += taille) await Promise.all(l.slice(i, i + taille).map(faire));
}
