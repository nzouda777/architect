import "server-only";
import { and, asc, eq, gte, isNull, lte, max, or, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { GenrePlan } from "@/ecrans/prof-b/contrats";
import type { CaseVue, JourVue, PlanVue } from "@/ecrans/prof-b/PrfPlan/PrfPlan";
import { ajouterJours, aToronto, jourIso, jourMoisIso, jourNommeIso, jourSemaine, lundiDe } from "@/i18n/dates-prof";
import { messages } from "@/messages";
import { t, type Tx } from "@/server/db";
import { courte, etatReel, type MaClasse } from "@/server/prof-a/commun";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b.PrfPlan" });
const p = t.planItems;
export const PAR_JOUR = 12;

/** Le genre se lit dans le détail écrit : c'est lui que la base garde. */
const DEBUTS: [string, GenrePlan][] = [["Leçon", "lecon"], ["Défi", "defi"], ["Au tableau", "tableau"], ["Groupe", "groupe"], ["À rendre", "rendre"]];
const genreDe = (detail: string, lecon: string | null, defi: string | null): GenrePlan => DEBUTS.find(([d]) => detail.startsWith(d))?.[1] ?? (defi ? "defi" : lecon ? "lecon" : "hors");
/** « Lundi 4 » */
const nomJour = (iso: string) => jourNommeIso(iso).replace(/\s\p{L}+$/u, "").replace(/\s1er$/, " 1er");

export async function semaine(tx: Tx, classe: string, lundi: string, maintenant: Date): Promise<JourVue[]> {
  const vendredi = ajouterJours(lundi, 4);
  const l = await tx.select({ id: p.id, jour: p.day, titre: p.title, detail: p.detail, lecon: p.lessonId, defi: p.assignmentId }).from(p).where(and(eq(p.classId, classe), gte(p.day, lundi), lte(p.day, vendredi))).orderBy(asc(p.day), asc(p.position));
  const a = t.assignments;
  const [debut, fin] = [aToronto(lundi, 0), aToronto(ajouterJours(lundi, 5), 0)];
  // Un défi donné dans l'application se montre le jour où il ouvre, sans être recopié dans le plan.
  const defis = await tx.select({ id: a.id, titre: a.title, status: a.status, opensAt: a.opensAt, dueAt: a.dueAt }).from(a).where(and(eq(a.classId, classe), isNull(a.deletedAt), or(eq(a.status, "programme"), eq(a.status, "ouvert"), eq(a.status, "termine")), gte(a.opensAt, debut), lte(a.opensAt, fin))).orderBy(asc(a.opensAt), asc(a.title));
  return Array.from({ length: 5 }, (_, i) => {
    const iso = ajouterJours(lundi, i);
    const ecrites = l.filter((x) => x.jour === iso);
    const cases: CaseVue[] = ecrites.map((x) => ({ id: x.id, titre: x.titre, detail: x.detail, genre: genreDe(x.detail, x.lecon, x.defi) }));
    const donnes = defis.filter((d) => d.opensAt && jourIso(d.opensAt) === iso && !l.some((x) => x.defi === d.id) && !ecrites.some((x) => x.titre === d.titre));
    return {
      iso,
      nom: nomJour(iso),
      cases: [...cases, ...donnes.map((d): CaseVue => ({ id: d.id, defi: d.id, titre: d.titre, genre: "defi", detail: texte({ ouvert: "defiOuvert" as const, programme: "defiPrevu" as const, termine: "defiFini" as const, brouillon: "defiPrevu" as const }[etatReel(d, maintenant)]) }))],
    };
  });
}

/** Une semaine demandée dans l'adresse : n'importe quel jour de cette semaine, à un an près. */
const demandee = (v: string | undefined, auj: string): string | null => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && Math.abs(Date.parse(v) - Date.parse(auj)) < 400 * 86_400_000 ? lundiDe(v) : null);

/** Sans demande : cette semaine, ou la prochaine semaine préparée si celle-ci est vide. La fin de semaine regarde devant. */
export async function lundiPropose(tx: Tx, classe: string, voulue: string | undefined, maintenant: Date): Promise<string> {
  const auj = jourIso(maintenant);
  const dite = demandee(voulue, auj);
  if (dite) return dite;
  const cette = ajouterJours(lundiDe(auj), jourSemaine(auj) > 5 ? 7 : 0);
  const [suivante] = await tx.select({ jour: p.day }).from(p).where(and(eq(p.classId, classe), gte(p.day, cette), lte(p.day, ajouterJours(cette, 25)))).orderBy(asc(p.day)).limit(1);
  return suivante ? lundiDe(suivante.jour) : cette;
}

export async function lirePlan(tx: Tx, classes: readonly MaClasse[], classe: MaClasse | undefined, voulue: string | undefined, maintenant: Date): Promise<PlanVue> {
  const lundi = classe ? await lundiPropose(tx, classe.id, voulue, maintenant) : lundiDe(jourIso(maintenant));
  const jours = classe ? await semaine(tx, classe.id, lundi, maintenant) : Array.from({ length: 5 }, (_, i) => ({ iso: ajouterJours(lundi, i), nom: nomJour(ajouterJours(lundi, i)), cases: [] }));
  return { classe: classe ? courte(classe) : null, classes: classes.map(courte), date: jourMoisIso(lundi), jours, ...(classe ? { voisines: { avant: ajouterJours(lundi, -7), apres: ajouterJours(lundi, 7) } } : {}) };
}

export async function garderUneCase(tx: Tx, d: { classe: string; case: string | null; jour: string; titre: string; genre: GenrePlan }): Promise<{ etat: "enregistre" } | { etat: "plein" }> {
  // Deux ajouts en même temps ne prennent pas la même place dans la journée.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`plan:${d.classe}`}))`);
  const [ancienne] = d.case ? await tx.select({ jour: p.day, detail: p.detail, position: p.position }).from(p).where(and(eq(p.id, d.case), eq(p.classId, d.classe))) : [];
  if (d.case && !ancienne) throw new Error("Élément du plan introuvable");
  // « À rendre 16 h » garde son heure tant que le genre ne change pas.
  const detail = ancienne && genreDe(ancienne.detail, null, null) === d.genre ? ancienne.detail : texte(d.genre);
  if (d.case && ancienne?.jour === d.jour) {
    await tx.update(p).set({ title: d.titre, detail, byAi: false }).where(and(eq(p.id, d.case), eq(p.classId, d.classe)));
    return { etat: "enregistre" };
  }
  const [n] = await tx.select({ position: max(p.position), nombre: sql<number>`count(*)::int` }).from(p).where(and(eq(p.classId, d.classe), eq(p.day, d.jour)));
  if ((n?.nombre ?? 0) >= PAR_JOUR) return { etat: "plein" };
  const position = n?.position == null ? 0 : n.position + 1;
  if (d.case) await tx.update(p).set({ title: d.titre, detail, day: d.jour, position, byAi: false }).where(and(eq(p.id, d.case), eq(p.classId, d.classe)));
  else await tx.insert(p).values({ classId: d.classe, day: d.jour, position, title: d.titre, detail });
  return { etat: "enregistre" };
}
export const retirerCase = async (tx: Tx, classe: string, id: string): Promise<void> => void (await tx.delete(p).where(and(eq(p.id, id), eq(p.classId, classe))));
