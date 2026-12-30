import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";
import { PROGRAMMES_IA, type Programme } from "./consignes";
import type { Contexte } from "./controles";

// Le budget du mois, à l'heure de Toronto. Chaque tâche réserve son coût le plus haut avant d'appeler le modèle, puis paie son coût vrai.
// Le verrou ne dure que le temps de la réservation : deux demandes en même temps ne lisent jamais le même reste.

/** Utilisé tant que l'équipe n'a rien réglé : 50 $ par mois. Prudent : sans réglage, l'IA s'arrête tôt au lieu de coûter cher. */
export const BUDGET_DEFAUT_CENTS = 5000;
export const LIBERTES = ["fidele", "equilibre", "creatif"] as const satisfies readonly Contexte["liberte"][];
export interface Regles {
  liberte: Contexte["liberte"];
  programme: Programme;
  quotaGratuit: number;
  quotaPro: number;
  alerte: number;
  budgetCents: number;
  photos: boolean;
}
export const CLES = { liberte: "ia.liberte", programme: "ia.programme", quotaGratuit: "ia.quota_gratuit", quotaPro: "ia.quota_pro", alerte: "ia.alerte_budget", budgetCents: "ia.budget_cents", photos: "ia.photos" } as const satisfies Record<keyof Regles, string>;
const entier = (v: unknown, defaut: number, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : defaut);

export async function lireRegles(tx: Tx): Promise<Regles> {
  const l = new Map((await tx.select({ cle: t.platformSettings.key, v: t.platformSettings.value }).from(t.platformSettings).where(inArray(t.platformSettings.key, Object.values(CLES)))).map((x) => [x.cle, x.v]));
  return {
    liberte: LIBERTES.find((x) => x === l.get(CLES.liberte)) ?? "fidele",
    programme: PROGRAMMES_IA.find((x) => x === l.get(CLES.programme)) ?? "QC",
    quotaGratuit: entier(l.get(CLES.quotaGratuit), 5, 1000),
    quotaPro: entier(l.get(CLES.quotaPro), 60, 10_000),
    alerte: entier(l.get(CLES.alerte), 80, 100),
    budgetCents: entier(l.get(CLES.budgetCents), BUDGET_DEFAUT_CENTS, 100_000_000),
    photos: l.get(CLES.photos) === true,
  };
}

const MOIS = sql`(date_trunc('month', now() at time zone 'America/Toronto') at time zone 'America/Toronto')`;
/** Dépensé et réservé ce mois-ci, en millièmes de cent. `sauf` : la tâche qui demande. */
export async function depense(tx: Tx, sauf?: string): Promise<number> {
  const [u] = await tx.select({ n: sql<string>`coalesce(sum(${t.aiUsage.costMillicents}), 0)` }).from(t.aiUsage).where(sql`${t.aiUsage.createdAt} >= ${MOIS}`);
  const [r] = await tx
    .select({ n: sql<string>`coalesce(sum((${t.aiJobs.options}->>'reserve')::bigint), 0)` })
    .from(t.aiJobs)
    .where(and(eq(t.aiJobs.status, "en_cours"), sql`${t.aiJobs.options} ? 'reserve'`, sauf ? sql`${t.aiJobs.id} <> ${sauf}::uuid` : undefined));
  return Number(u?.n ?? 0) + Number(r?.n ?? 0);
}
export const pourcent = (millicents: number, budgetCents: number): number => (budgetCents > 0 ? Math.floor(millicents / (budgetCents * 10)) : 100);

export type Reservation = { ok: true; alerte: number | null } | { ok: false };
/** Prend sa place dans le budget. À appeler sous le rôle système, dans la transaction qui met la tâche en cours. */
export async function reserver(tx: Tx, tache: string, cout: number, r: Pick<Regles, "budgetCents" | "alerte">): Promise<Reservation> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('ia.budget', 0))`);
  const avant = await depense(tx, tache);
  if (avant + cout > r.budgetCents * 1000) return { ok: false };
  const p = pourcent(avant + cout, r.budgetCents);
  return { ok: true, alerte: r.alerte > 0 && p >= r.alerte ? p : null };
}
/** Reste-t-il de quoi faire une petite demande ? Pour l'écran seulement : la vraie barrière est `reserver`. */
export const epuise = async (tx: Tx, r: Pick<Regles, "budgetCents">): Promise<boolean> => (await depense(tx)) >= r.budgetCents * 1000;
