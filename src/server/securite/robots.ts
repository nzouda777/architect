import "server-only";

/** Nom du champ piège des formulaires publics : invisible, hors tabulation. Une personne ne le remplit jamais. */
export const CHAMP_PIEGE = "site_web";

/**
 * Contrôle invisible des robots. Le champ piège marche partout. Vercel BotID se branche ici quand le compte Vercel existe :
 * le paquet `botid` ne répond que sur Vercel, il n'y a donc rien à appeler avant. Voir `docs/acces.md`.
 */
export const estRobot = (formulaire: { get(nom: string): unknown }): boolean => {
  const v = formulaire.get(CHAMP_PIEGE);
  return typeof v === "string" && v.trim() !== "";
};
