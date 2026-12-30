/** La courbe « Parties jouées par jour » : tracés et repères, dans le cadre 640 × 250 de la maquette. */
export interface PointJour {
  /** Jour du mois, de 1 à 31. */
  jour: number;
  valeur: number;
}
const [GAUCHE, DROITE, HAUT, BAS] = [44, 630, 20, 220];

/** Le plus petit sommet rond, divisible par quatre, au-dessus de la plus grande valeur. */
export function echelle(max: number): number {
  if (max <= 4) return 4;
  const dix = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 6, 8, 10, 12, 20].map((n) => n * dix).find((n) => n >= max && n % 4 === 0) ?? 20 * dix;
}

/** Un jour sans mesure reste un trou : la ligne s'arrête, puis reprend. Elle ne devine rien. */
function tracer(points: PointJour[], x: (j: number) => number, y: (v: number) => number): string {
  return points.map((p, i) => `${i && points[i - 1]!.jour === p.jour - 1 ? "L" : "M"}${x(p.jour)} ${y(p.valeur)}`).join("");
}

export function tracerCourbe(ceMois: PointJour[], avant: PointJour[]) {
  const [mois, precedent] = [ceMois, avant].map((l) => [...l].sort((a, b) => a.jour - b.jour)) as [PointJour[], PointJour[]];
  const fin = Math.max(2, ...mois.map((p) => p.jour));
  const vus = precedent.filter((p) => p.jour <= fin);
  const haut = echelle(Math.max(0, ...mois.map((p) => p.valeur), ...vus.map((p) => p.valeur)));
  const rond = (n: number) => Math.round(n * 10) / 10;
  const x = (j: number) => rond(GAUCHE + ((j - 1) / (fin - 1)) * (DROITE - GAUCHE));
  const y = (v: number) => rond(BAS - (v / haut) * (BAS - HAUT));
  const sommet = mois.length ? mois.reduce((a, b) => (b.valeur > a.valeur ? b : a)) : null;
  return {
    graduations: [4, 3, 2, 1, 0].map((n) => ({ valeur: (haut / 4) * n, y: y((haut / 4) * n) })),
    jours: [...new Set([1, Math.round(1 + (fin - 1) / 3), Math.round(1 + ((fin - 1) * 2) / 3), fin])].map((j) => ({ jour: j, x: x(j) })),
    ligne: tracer(mois, x, y),
    avant: tracer(vus, x, y),
    sommet: sommet && { ...sommet, x: x(sommet.jour), y: y(sommet.valeur) },
  };
}
