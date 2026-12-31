import { idStable } from "../semis";

export { ajouter, type BaseSemis as BaseDemo } from "../semis";

/** Le monde des maquettes est figé le mardi 29 décembre 2026 à 23 h, heure de Québec. */
export const DEMO_MAINTENANT = new Date("2026-12-29T23:00:00-05:00");

/** Heure de Québec en hiver. */
export const le = (jour: string, heure = "12:00") => new Date(`${jour}T${heure}:00-05:00`);

/** Identifiant de Stripe inventé. Le mot « demo » le distingue d'un vrai et de ceux du double local. */
export const stripeDemo = (genre: "cus" | "sub" | "in", qui: "nadia" | "melanie") => `${genre}_demo_${qui}`;
export const demoId = (nom: string): string => idStable("architect-demo", nom);

/** Suite de nombres toujours pareille. */
export function hasard(graine: number): () => number {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** `n` entiers entre `min` et `max` dont la somme est exactement `somme`. */
export function repartir(n: number, somme: number, min: number, max: number, alea: () => number): number[] {
  if (somme < n * min || somme > n * max) throw new Error(`Répartition impossible : ${n} valeurs, somme ${somme}, de ${min} à ${max}`);
  const moyenne = somme / n;
  const ecart = Math.min(moyenne - min, max - moyenne, 12);
  const v = Array.from({ length: n }, () => Math.min(max, Math.max(min, Math.round(moyenne + (alea() * 2 - 1) * ecart))));
  let reste = somme - v.reduce((a, b) => a + b, 0);
  for (let i = 0; reste !== 0; i = (i + 1) % n) {
    const pas = Math.sign(reste);
    const suivant = v[i]! + pas;
    if (suivant >= min && suivant <= max) {
      v[i] = suivant;
      reste -= pas;
    }
  }
  return v;
}
