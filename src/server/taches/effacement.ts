import "server-only";
import { and, eq, inArray, isNotNull, lt, lte, sql } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { effacerEcheances } from "@/server/fam/donnees";
import { stockage } from "@/server/fichiers/stockage";

// Chaque nuit : ce que l'application a promis d'effacer. Les fichiers partent avant les lignes : si le stockage est en panne,
// la ligne reste et la nuit suivante recommence. Un compte qui résiste n'arrête pas les autres.

const LOT = 100;
/** Trace des tâches et des courriels : utile pour une panne récente, pas pour toujours. */
const TRACES = "90 days";

async function effacerFichiers(cles: readonly (string | null)[]): Promise<number> {
  const l = [...new Set(cles.filter((c) => c !== null))];
  for (const c of l) await stockage().effacer(c);
  return l.length;
}

export interface Comptes {
  comptes: number;
  /** Un abonnement court encore : le paiement doit l'arrêter d'abord. */
  abonnes: number;
  echecs: number;
  fichiers: number;
}
/** Comptes d'adultes dont les 30 jours sont passés, avec leurs cours et leurs exports. */
export async function effacerComptes(): Promise<Comptes> {
  const r: Comptes = { comptes: 0, abonnes: 0, echecs: 0, fichiers: 0 };
  const dus = await avecSysteme("comptes à effacer", (tx) => tx.select({ id: t.users.id }).from(t.users).where(lte(t.users.eraseBy, sql`now()`)).orderBy(t.users.eraseBy).limit(LOT));
  for (const { id } of dus) {
    try {
      const { paye, cles } = await avecSysteme("fichiers d'un compte à effacer", async (tx) => ({
        paye: (await tx.select({ id: t.subscriptions.id }).from(t.subscriptions).innerJoin(t.billingCustomers, eq(t.billingCustomers.id, t.subscriptions.customerId)).where(and(eq(t.billingCustomers.userId, id), inArray(t.subscriptions.status, ["actif", "echec"]), isNotNull(t.subscriptions.stripeSubscriptionId))).limit(1)).length > 0,
        cles: [
          ...(await tx.select({ cle: t.courseFiles.storageKey }).from(t.courseFiles).innerJoin(t.courses, eq(t.courses.id, t.courseFiles.courseId)).where(eq(t.courses.ownerId, id))),
          ...(await tx.select({ cle: t.exports_.storageKey }).from(t.exports_).where(eq(t.exports_.userId, id))),
          ...(await tx.select({ cle: t.dataRequests.storageKey }).from(t.dataRequests).where(eq(t.dataRequests.requestedBy, id))),
        ].map((x) => x.cle),
      }));
      if (paye) {
        r.abonnes++;
        continue;
      }
      r.fichiers += await effacerFichiers(cles);
      const fait = await avecSysteme("effacement d'un compte", (tx) => tx.execute<{ ok: boolean }>(sql`select app.effacer_compte(${id}::uuid) as ok`));
      if (fait.rows[0]?.ok) r.comptes++;
    } catch {
      r.echecs++;
    }
  }
  // Un nombre, jamais un identifiant : ce message va dans les journaux techniques.
  if (r.echecs || r.abonnes) console.error(`Effacement en retard : ${r.echecs} en échec, ${r.abonnes} encore abonnés`);
  return r;
}

/** Exports périmés : le fichier part, la ligne reste sans fichier. */
async function effacerExports(): Promise<number> {
  const e = t.exports_;
  const l = await avecSysteme("exports périmés", (tx) => tx.select({ id: e.id, cle: e.storageKey }).from(e).where(and(isNotNull(e.storageKey), lt(e.expiresAt, sql`now()`))).limit(500));
  if (!l.length) return 0;
  await effacerFichiers(l.map((x) => x.cle));
  await avecSysteme("exports périmés", (tx) => tx.update(e).set({ storageKey: null }).where(inArray(e.id, l.map((x) => x.id))));
  return l.length;
}

const oublierTraces = () =>
  avecSysteme("vieilles traces de tâches", async (tx) => {
    await tx.execute(sql`delete from job_runs where started_at < now() - ${TRACES}::interval`);
    await tx.execute(sql`delete from email_log where created_at < now() - ${TRACES}::interval`);
  });

export async function effacer() {
  const { eleves, retards, imports, copies } = await effacerEcheances();
  const comptes = await effacerComptes();
  const exports = await effacerExports();
  await oublierTraces();
  return { eleves, retards, imports, copies, ...comptes, exports };
}
