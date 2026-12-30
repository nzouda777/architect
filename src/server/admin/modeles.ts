import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import type { DonneesModele } from "@/ecrans/admin/AdmModele/AdmModele";
import { DEPART_MOTS, LETTRES, NOMBRES, reglables, type ReglagesMots } from "@/ecrans/admin/AdmModele/reglages";
import { cheminEssai, jeuDuCatalogue } from "@/ecrans/site/SitJeux/jeux";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";

// Les versions d'un modèle. Une version mise en service ne change plus jamais : on en fait une nouvelle, ou on revient à une ancienne.

const v = t.gameTemplateVersions;
const VERSIONS_MAX = 20;
type Brut = Record<string, string | number | boolean>;
const lireReglages = (r: Brut): ReglagesMots => ({
  lettres: LETTRES.find((x) => x === r.lettres) ?? DEPART_MOTS.lettres,
  mots: NOMBRES.find((x) => x === r.mots) ?? DEPART_MOTS.mots,
  diagonales: r.diagonales === true,
  indice: r.indice !== false,
  voix: r.voix !== false,
});
const pareils = (a: ReglagesMots, b: ReglagesMots) => (Object.keys(a) as (keyof ReglagesMots)[]).every((k) => a[k] === b[k]);

export async function lireModele(tx: Tx, slug: string): Promise<DonneesModele> {
  const m = t.gameTemplates;
  const [x] = await tx.select({ nom: m.name, ile: m.islandName, etat: m.status }).from(m).where(eq(m.slug, slug));
  if (!x) throw new Error("Modèle introuvable après le contrôle");
  const versions = await tx.select({ id: v.id, version: v.version, etat: v.status, reglages: v.settings }).from(v).where(eq(v.templateSlug, slug)).orderBy(desc(v.version)).limit(VERSIONS_MAX);
  const [brouillon, service] = [versions.find((y) => y.etat === "brouillon"), versions.find((y) => y.etat === "en_service")];
  // Le site public nomme « phare » le modèle « quiz ».
  const essai = jeuDuCatalogue(slug === "quiz" ? "phare" : slug);
  return {
    slug,
    nom: x.ile,
    nomAdulte: x.nom,
    actif: x.etat === "actif",
    version: service?.version ?? null,
    brouillon: brouillon?.version ?? null,
    reglages: reglables(slug) ? lireReglages((brouillon ?? service)?.reglages ?? {}) : null,
    essai: essai?.essai ? cheminEssai(essai.cle) : null,
    versions: versions.map(({ id, version, etat }) => ({ id, version, etat })),
  };
}

/** Une seule personne à la fois touche aux versions d'un modèle. */
const verrouiller = (tx: Tx, slug: string) => tx.select({ slug: t.gameTemplates.slug }).from(t.gameTemplates).where(eq(t.gameTemplates.slug, slug)).for("update");
const enService = async (tx: Tx, slug: string) => (await tx.select({ id: v.id, version: v.version, reglages: v.settings }).from(v).where(and(eq(v.templateSlug, slug), eq(v.status, "en_service"))))[0];
const retirer = (tx: Tx, id: string) => tx.update(v).set({ status: "retiree" }).where(eq(v.id, id));

export async function reglerVersion(tx: Tx, qui: Adulte, slug: string, reglages: ReglagesMots, publier: boolean) {
  if (!reglables(slug)) return { etat: "sansReglage" as const };
  await verrouiller(tx, slug);
  const actuelle = await enService(tx, slug);
  const [brouillon] = await tx.select({ id: v.id, version: v.version }).from(v).where(and(eq(v.templateSlug, slug), eq(v.status, "brouillon"))).orderBy(desc(v.version)).limit(1);
  if (!brouillon && actuelle && pareils(lireReglages(actuelle.reglages), reglages)) return { etat: "pareil" as const };
  if (publier && actuelle) await retirer(tx, actuelle.id);
  const etat = publier ? { status: "en_service" as const, publishedAt: new Date() } : { status: "brouillon" as const };
  let ligne = brouillon;
  if (ligne) await tx.update(v).set({ settings: { ...reglages }, createdBy: qui.userId, ...etat }).where(eq(v.id, ligne.id));
  else {
    const [derniere] = await tx.select({ n: v.version }).from(v).where(eq(v.templateSlug, slug)).orderBy(desc(v.version)).limit(1);
    [ligne] = await tx.insert(v).values({ templateSlug: slug, version: (derniere?.n ?? 0) + 1, settings: { ...reglages }, createdBy: qui.userId, ...etat }).returning({ id: v.id, version: v.version });
  }
  if (!ligne) throw new Error("Version non enregistrée");
  return { etat: publier ? ("enService" as const) : ("brouillon" as const), id: ligne.id, version: ligne.version, avant: actuelle?.version ?? null };
}

/** Revenir à une version déjà servie. Les jeux créés entre-temps gardent la leur. */
export async function revenirA(tx: Tx, slug: string, id: string) {
  await verrouiller(tx, slug);
  const [voulue] = await tx.select({ version: v.version }).from(v).where(and(eq(v.id, id), eq(v.templateSlug, slug), eq(v.status, "retiree")));
  if (!voulue) return { etat: "change" as const };
  const actuelle = await enService(tx, slug);
  if (actuelle) await retirer(tx, actuelle.id);
  await tx.update(v).set({ status: "en_service", publishedAt: new Date() }).where(eq(v.id, id));
  return { etat: "revenue" as const, id, version: voulue.version, avant: actuelle?.version ?? null };
}

export async function basculerModele(tx: Tx, slug: string, vers: "actif" | "desactive") {
  const m = t.gameTemplates;
  const l = await tx.update(m).set({ status: vers, updatedAt: new Date() }).where(and(eq(m.slug, slug), ne(m.status, vers))).returning({ slug: m.slug });
  return { etat: l.length ? ("fait" as const) : ("deja" as const), vers };
}
