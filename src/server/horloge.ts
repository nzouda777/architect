import "server-only";

/**
 * L'heure du serveur. Avec `DATE_DEMO` (ex. 2026-12-29T23:00:00-05:00), les écrans montrent le monde des maquettes.
 * Ignorée sur Vercel en production. Ne sert jamais à la sécurité : sessions, blocages et liens lisent l'heure de la base.
 */
export function maintenant(): Date {
  const demo = process.env.DATE_DEMO;
  if (demo && process.env.VERCEL_ENV !== "production") {
    const d = new Date(demo);
    if (Number.isNaN(d.getTime())) throw new Error("DATE_DEMO n'est pas une date");
    return d;
  }
  return new Date();
}
