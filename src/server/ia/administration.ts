import "server-only";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { messages } from "@/messages";
import type { Adulte } from "@/server/acces/identite";
import { chiffre, lireMesures, type Mesures } from "@/server/admin/mesures";
import { t, type Tx } from "@/server/db";
import { TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import { CLES, depense, lireRegles, pourcent, type Regles } from "./budget";
import { RESULTAT_JEU } from "./resultats";

// AdminIATypes et AdminIAReglages : ce que l'équipe règle, appliqué dès la demande suivante.

export async function offrirType(tx: Tx, type: TypeJeu, offert: boolean) {
  const m = t.gameTemplates;
  await tx.update(m).set({ offeredToTeachers: offert, updatedAt: new Date() }).where(eq(m.slug, type));
  return { etat: "fait" as const, offert };
}
export const typesOfferts = async (tx: Tx): Promise<TypeJeu[]> => {
  const l = new Set((await tx.select({ slug: t.gameTemplates.slug }).from(t.gameTemplates).where(eq(t.gameTemplates.offeredToTeachers, true))).map((x) => x.slug));
  return TYPES.filter((x) => l.has(x));
};

/** Relecture obligatoire, source affichée et noms bloqués ne sont pas dans cette liste : rien ne les éteint. */
export async function reglerIA(tx: Tx, qui: { userId: string }, r: Regles) {
  const avant = await lireRegles(tx);
  for (const [champ, cle] of Object.entries(CLES) as [keyof Regles, string][]) {
    if (avant[champ] === r[champ]) continue;
    const set = { value: r[champ], updatedBy: qui.userId, updatedAt: new Date() };
    await tx.insert(t.platformSettings).values({ key: cle, ...set }).onConflictDoUpdate({ target: t.platformSettings.key, set });
  }
  return { etat: "fait" as const, avant };
}

export interface Garde {
  type: TypeJeu;
  pourcent: number;
}
/** En dessous, un pourcentage ne veut rien dire. */
const LIGNES_MIN = 20;
/**
 * Lignes gardées sans correction, par type : sur les jeux validés par une personne depuis 90 jours.
 * Un type avec trop peu de lignes n'a pas de chiffre : l'écran le dit.
 */
export async function lignesGardees(tx: Tx): Promise<Garde[]> {
  const j = t.aiJobs;
  const l = await tx
    .select({ type: j.templateSlug, result: j.result })
    .from(j)
    .where(and(eq(j.kind, "proposition"), eq(j.status, "valide"), isNotNull(j.result), sql`${j.finishedAt} > now() - interval '90 days'`))
    .limit(2000);
  const total = new Map<string, [gardees: number, montrees: number]>();
  for (const x of l) {
    const r = RESULTAT_JEU.safeParse(x.result);
    if (!x.type || !r.success) continue;
    const vues = r.data.lignes.filter((y) => !y.reserve);
    const [g, m] = total.get(x.type) ?? [0, 0];
    total.set(x.type, [g + vues.filter((y) => y.garde && y.doute !== "corrigee").length, m + vues.length]);
  }
  return TYPES.flatMap((type) => {
    const [g, m] = total.get(type) ?? [0, 0];
    return m >= LIGNES_MIN ? [{ type, pourcent: Math.round((100 * g) / m) }] : [];
  }).sort((a, b) => b.pourcent - a.pourcent);
}

/** Les trois chiffres du haut. Le budget est lu en direct quand le rôle peut lire les coûts, sinon dans la mesure de la nuit. */
export async function chiffresIA(tx: Tx, m: Mesures, textes: { secondes: (n: number) => string; abandonnes: (n: string) => string; alerte: (n: number) => string }, coutsLisibles: boolean) {
  const regles = await lireRegles(tx);
  const secondes = m.lire("ia_secondes_par_jeu");
  const publies = m.lire("ia_publies_pourcent");
  const budget = coutsLisibles ? { valeur: `${pourcent(await depense(tx), regles.budgetCents)} %`, detail: textes.alerte(regles.alerte) } : chiffre(m, "ia_budget_pourcent", textes.alerte(regles.alerte), (n) => `${n} %`);
  return [
    chiffre(m, "ia_jeux_mois", secondes === null ? null : textes.secondes(secondes)),
    chiffre(m, "ia_publies_pourcent", publies === null ? null : textes.abandonnes(String(100 - publies)), (n) => `${n} %`),
    budget,
  ];
}
const texte = createTranslator({ locale: "fr-CA", messages, namespace: "ia.AdminIA" });
/** Les chiffres du haut, pour les quatre pages « Moteur IA ». */
export const cadreIA = async (tx: Tx, qui: Pick<Adulte, "roles">) =>
  chiffresIA(tx, await lireMesures(tx), { secondes: (n) => texte("secondes", { n }), abandonnes: (n) => texte("abandonnes", { n }), alerte: (n) => texte("alerte", { n }) }, qui.roles.includes("administration"));
