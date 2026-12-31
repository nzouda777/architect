// Les treize lieux de la Baie des cartes, repris de reference/source/Arcade.dc.html. Le tracé est dans `trace.ts`, chargé avec le plateau.

/** Le nom dans une phrase, et le centre sur la carte. */
export const LIEUX = {
  QC: { nom: "le Québec", x: 711, y: 588 },
  ON: { nom: "l’Ontario", x: 559, y: 694 },
  AB: { nom: "l’Alberta", x: 211, y: 547 },
  BC: { nom: "la Colombie-Britannique", x: 104, y: 504 },
  MB: { nom: "le Manitoba", x: 404, y: 595 },
  SK: { nom: "la Saskatchewan", x: 304, y: 591 },
  NU: { nom: "le Nunavut", x: 416, y: 366 },
  NT: { nom: "les Territoires du Nord-Ouest", x: 242, y: 352 },
  YT: { nom: "le Yukon", x: 107, y: 292 },
  NL: { nom: "Terre-Neuve-et-Labrador", x: 819, y: 523 },
  NB: { nom: "le Nouveau-Brunswick", x: 830, y: 692 },
  NS: { nom: "la Nouvelle-Écosse", x: 878, y: 710 },
  PE: { nom: "l’Île-du-Prince-Édouard", x: 879, y: 677 },
} as const;
export type Lieu = keyof typeof LIEUX;
export const CODES = Object.keys(LIEUX) as [Lieu, ...Lieu[]];
export const estLieu = (x: unknown): x is Lieu => typeof x === "string" && Object.hasOwn(LIEUX, x);
/** Sans son article, comme sur une étiquette. */
export const nomSeul = (l: Lieu): string => LIEUX[l].nom.replace(/^(?:le|la|les) |^l’/, "");

/** De quel côté chercher, quand l'élève a touché `de` au lieu de `vers`. */
export function direction(de: Lieu, vers: Lieu): "est" | "ouest" | "sud" | "nord" {
  const [x, y] = [LIEUX[vers].x - LIEUX[de].x, LIEUX[vers].y - LIEUX[de].y];
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? "est" : "ouest") : y > 0 ? "sud" : "nord";
}
