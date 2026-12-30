import "server-only";
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { MaterielVue } from "@/ecrans/prof-b/PrfMateriel/PrfMateriel";
import { jourMoisIso } from "@/i18n/dates-prof";
import { t, type Tx } from "@/server/db";
import { courte, elevesDe, type MaClasse, type Qui } from "@/server/prof-a/commun";
import { versionRelue } from "./biblio";
import { lundiPropose, semaine } from "./plan";

export async function lireMateriel(tx: Tx, qui: Qui, classes: readonly MaClasse[], classe: MaClasse | undefined, maintenant: Date): Promise<MaterielVue> {
  const lundi = classe ? await lundiPropose(tx, classe.id, undefined, maintenant) : null;
  const jeux = await tx
    .select({ id: t.games.id, titre: t.games.title })
    .from(t.games)
    .where(and(inArray(t.games.templateSlug, ["cartes", "paires"]), eq(t.games.status, "pret"), isNull(t.games.deletedAt), versionRelue(tx), or(eq(t.games.ownerId, qui.userId), isNull(t.games.ownerId))))
    .orderBy(sql`${t.games.ownerId} is null`, desc(t.games.updatedAt), asc(t.games.title))
    .limit(100);
  return {
    classe: classe ? courte(classe) : null,
    classes: classes.map(courte),
    eleves: classe ? (await elevesDe(tx, classe.id)).map((e) => e.nom) : [],
    jeux,
    plan: { date: lundi ? jourMoisIso(lundi) : "", jours: classe && lundi ? await semaine(tx, classe.id, lundi, maintenant) : [] },
  };
}
