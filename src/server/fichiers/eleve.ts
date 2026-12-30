import "server-only";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { stockage } from "./stockage";

/**
 * Efface les fichiers où figure un élève : son bilan, la copie demandée par son parent, et les résultats des défis qu'il a reçus,
 * où son prénom est écrit avec ceux de sa classe. À appeler avant d'effacer sa ligne : après, plus rien ne mène à ces fichiers.
 */
export async function effacerFichiersEleve(eleve: string): Promise<number> {
  const [e, d, x] = [t.exports_, t.dataRequests, t.assignmentTargets];
  const { exports, copies } = await avecSysteme("fichiers d'un élève à effacer", async (tx) => ({
    exports: await tx
      .select({ id: e.id, cle: e.storageKey })
      .from(e)
      .where(and(isNotNull(e.storageKey), or(eq(e.studentId, eleve), and(eq(e.kind, "resultats"), inArray(e.assignmentId, tx.select({ id: x.assignmentId }).from(x).where(eq(x.studentId, eleve))))))),
    copies: await tx.select({ id: d.id, cle: d.storageKey }).from(d).where(and(isNotNull(d.storageKey), eq(d.studentId, eleve))),
  }));
  const cles = [...exports, ...copies].map((l) => l.cle!);
  if (!cles.length) return 0;
  for (const c of cles) await stockage().effacer(c);
  await avecSysteme("fichiers d'un élève à effacer", async (tx) => {
    if (exports.length) await tx.update(e).set({ storageKey: null }).where(inArray(e.id, exports.map((l) => l.id)));
    if (copies.length) await tx.update(d).set({ storageKey: null }).where(inArray(d.id, copies.map((l) => l.id)));
  });
  return cles.length;
}
