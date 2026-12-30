import "server-only";
import { and, asc, countDistinct, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { Resultat, Resultats } from "@/ecrans/prof-b/PrfRecherche/PrfRecherche";
import { fichesAide } from "@/ecrans/site/SitAide/articles";
import { chercher as chercherAide } from "@/ecrans/site/SitAide/recherche";
import { jourCourt } from "@/i18n/dates-prof";
import { messages } from "@/messages";
import { route } from "@/routes";
import { t, type Tx } from "@/server/db";
import { complet, elevesDe, type MaClasse, type Qui } from "@/server/prof-a/commun";
import { jeuContient, versionRelue } from "./biblio";
import { contient, decouper, motsCherches } from "./mots";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b" });
const notionAvecArticle = createTranslator({ locale: "fr-CA", messages, namespace: "prof-a.commun" });
const PAR_TYPE = 40;

/** Jeux que je peux donner : les miens, ceux d'Architect, ceux que la relecture a publiés. */
async function jeux(tx: Tx, qui: Qui, demandes: string[][]): Promise<Resultat[]> {
  const publie = sql<boolean>`exists (select 1 from ${t.libraryItems} li where li.game_id = ${complet(t.games.id)} and li.status = 'publie')`;
  const l = await tx
    .select({ id: t.games.id, titre: t.games.title, annee: t.games.grade, deMoi: sql<boolean>`${complet(t.games.ownerId)} is not distinct from ${qui.userId}::uuid`, publie })
    .from(t.games)
    .where(and(eq(t.games.status, "pret"), isNull(t.games.deletedAt), versionRelue(tx), or(eq(t.games.ownerId, qui.userId), isNull(t.games.ownerId), publie), jeuContient(demandes)))
    .orderBy(sql`${complet(t.games.ownerId)} is distinct from ${qui.userId}::uuid`, desc(t.games.updatedAt), asc(t.games.title))
    .limit(PAR_TYPE);
  return l.map((j) => {
    const annee = j.annee ? texte("commun.annee", { n: j.annee }) : null;
    return { cle: `jeu:${j.id}`, type: "jeux", titre: j.titre, detail: annee ? texte(!j.deMoi && j.publie ? "PrfRecherche.jeuBiblio" : "PrfRecherche.jeu", { annee }) : texte("PrfRecherche.jeuSans"), href: `${route("PrfDefi")}?jeu=${j.id}`, geste: "donner" };
  });
}

/** Mes élèves par leur prénom, et les groupes d'élèves bloqués sur une notion. */
async function eleves(tx: Tx, classes: readonly MaClasse[], demandes: string[][], brut: string): Promise<Resultat[]> {
  const mots = decouper(brut);
  const trouves: Resultat[] = [];
  for (const c of classes)
    for (const e of await elevesDe(tx, c.id)) {
      const nom = decouper(`${e.prenom} ${e.initiale}`);
      if (mots.length && mots.every((m) => nom.some((n) => n.startsWith(m)))) trouves.push({ cle: `eleve:${c.id}:${e.id}`, type: "eleves", titre: e.nom, detail: texte("PrfRecherche.eleve", { classe: c.nom }), href: route("PrfFiche", { id: e.id }), geste: "voir" });
    }
  if (!classes.length) return trouves;
  const n = t.skillProgress;
  const bloques = await tx
    .select({ classe: n.classId, slug: t.skills.slug, nom: t.skills.name, combien: countDistinct(n.studentId) })
    .from(n)
    .innerJoin(t.skills, eq(t.skills.slug, n.skillSlug))
    .innerJoin(t.enrollments, and(eq(t.enrollments.classId, n.classId), eq(t.enrollments.studentId, n.studentId), isNull(t.enrollments.leftAt)))
    .where(and(inArray(n.classId, classes.map((c) => c.id)), sql`${n.percent} < 50`))
    .groupBy(n.classId, t.skills.slug, t.skills.name);
  for (const b of bloques.filter((x) => contient(x.nom, demandes)).sort((a, z) => z.combien - a.combien)) {
    const c = classes.find((x) => x.id === b.classe);
    if (c) trouves.push({ cle: `bloque:${c.id}:${b.slug}`, type: "eleves", titre: texte("PrfRecherche.bloquent", { n: b.combien, notion: notionAvecArticle("notion", { slug: b.slug, nom: b.nom.toLowerCase() }) }), detail: c.nom, href: `${route("Suivi")}?classe=${c.id}`, geste: "voir" });
  }
  return trouves;
}

async function cours(tx: Tx, qui: Qui, demandes: string[][]): Promise<Resultat[]> {
  const c = await tx.select({ id: t.courses.id, titre: t.courses.title, le: t.courses.createdAt }).from(t.courses).where(and(eq(t.courses.ownerId, qui.userId), isNull(t.courses.deletedAt))).orderBy(desc(t.courses.createdAt)).limit(500);
  const l = await tx.select({ id: t.lessons.id, titre: t.lessons.title }).from(t.lessons).where(eq(t.lessons.ownerId, qui.userId)).orderBy(desc(t.lessons.createdAt)).limit(500);
  return [
    ...c.filter((x) => contient(x.titre, demandes)).map((x): Resultat => ({ cle: `cours:${x.id}`, type: "cours", titre: x.titre, detail: texte("PrfRecherche.leCours", { date: jourCourt(x.le) }), href: `${route("CoursIA")}?cours=${x.id}`, geste: "ouvrir" })),
    ...l.filter((x) => contient(x.titre, demandes)).map((x): Resultat => ({ cle: `lecon:${x.id}`, type: "cours", titre: x.titre, detail: texte("PrfRecherche.laLecon"), href: route("Ressource", { id: x.id }), geste: "ouvrir" })),
  ].slice(0, PAR_TYPE);
}

/** Tout ce que cette personne a le droit de voir, et rien d'autre. Les mots cherchés ne sont gardés nulle part. */
export async function chercher(tx: Tx, qui: Qui, classes: readonly MaClasse[], mots: string): Promise<Resultats> {
  const demandes = motsCherches(mots);
  if (!demandes.length) return { mots, total: 0, resultats: [] };
  const aide = chercherAide(fichesAide(), mots).map((f): Resultat => ({ cle: `aide:${f.cle}`, type: "aide", titre: f.titre, detail: texte("PrfRecherche.laAide"), href: route("SitArticle", { article: f.cle }), geste: "lire" }));
  const resultats = [...(await jeux(tx, qui, demandes)), ...(await eleves(tx, classes, demandes, mots)), ...(await cours(tx, qui, demandes)), ...aide];
  return { mots, total: resultats.length, resultats };
}
