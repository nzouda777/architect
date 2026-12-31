// Règles d'un mot de passe. Partagé avec les scripts, donc sans `server-only`.
export const MOT_MIN = 10;
export const MOT_MAX = 100;

/** Trop simple, ou tiré de l'adresse. */
export function motDevinable(brut: string, courriel: string): boolean {
  const mot = brut.normalize("NFKC").toLowerCase();
  const nom = courriel.toLowerCase().split("@")[0]!;
  return new Set(mot).size < 5 || mot.includes("architect") || (nom.length > 3 && mot.includes(nom)) || /^(?:motdepasse|password|azerty|qwerty|0?123456)/.test(mot);
}
