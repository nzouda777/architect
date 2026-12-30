import { createHash } from "node:crypto";
import { getTableColumns, type InferInsertModel } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgTable } from "drizzle-orm/pg-core";
import type * as schema from "../schema";

export type BaseDemo = Pick<NodePgDatabase<typeof schema>, "insert" | "select" | "execute">;

/** Le monde des maquettes est figé le mardi 29 décembre 2026 à 23 h, heure de Québec. */
export const DEMO_MAINTENANT = new Date("2026-12-29T23:00:00-05:00");

/** Heure de Québec en hiver. */
export const le = (jour: string, heure = "12:00") => new Date(`${jour}T${heure}:00-05:00`);

/** Identifiant stable tiré d'un nom : relancer le script retrouve les mêmes lignes. Forme UUID v7. */
export function demoId(nom: string): string {
  const h = createHash("sha256").update(`architect-demo:${nom}`).digest("hex");
  const variante = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `019b0000-${h.slice(8, 12)}-7${h.slice(13, 16)}-${variante}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

/** Ajoute ce qui manque, ne touche pas à ce qui existe. */
export async function ajouter<T extends PgTable>(db: BaseDemo, table: T, lignes: InferInsertModel<T>[]): Promise<void> {
  const parLot = Math.floor(60_000 / Object.keys(getTableColumns(table)).length);
  for (let i = 0; i < lignes.length; i += parLot) await db.insert(table).values(lignes.slice(i, i + parLot)).onConflictDoNothing();
}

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
