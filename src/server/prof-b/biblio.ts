import "server-only";
import { and, asc, count, desc, eq, exists, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { Modele } from "@/ecrans/prof-b/contrats";
import type { Biblio, BiblioVue, Filtre } from "@/ecrans/prof-b/PrfBiblio/PrfBiblio";
import type { PartageVue } from "@/ecrans/prof-b/PrfPartage/PrfPartage";
import { messages } from "@/messages";
import { t, type Tx } from "@/server/db";
import { modeleActif } from "@/server/modeles";
import { complet, type MaClasse, type Qui } from "@/server/prof-a/commun";
import { motsCherches } from "./mots";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "prof-b" });
export const PAR_PAGE = 24;

/** Une version relue par une personne. Sans elle, un jeu ne se montre à personne d'autre. */
export const versionRelue = (tx: Tx) => exists(tx.select({ n: sql`1` }).from(t.gameVersions).where(and(eq(t.gameVersions.gameId, t.games.id), isNotNull(t.gameVersions.validatedAt))));

/** Relu par une personne, et d'un modèle en service : le seul jeu qu'on propose. */
export const montrable = (tx: Tx) => and(versionRelue(tx), modeleActif(tx));

/** Ce qu'on cherche dans un jeu : titre, modèle, notion et matière. Mots entiers ou débuts de mots, sans accents. */
export const jeuContient = (demandes: readonly (readonly string[])[], plus?: SQL): SQL | undefined => {
  const foin = sql`(' ' || regexp_replace(app.sans_accents(concat_ws(' ', ${complet(t.games.title)}, (select m.name from ${t.gameTemplates} m where m.slug = ${complet(t.games.templateSlug)}), (select k.name from ${t.skills} k where k.slug = ${complet(t.games.skillSlug)}), replace(${complet(t.games.subject)}, '_', ' ')${plus ? sql`, ${plus}` : sql``})), '[^a-z0-9]+', ' ', 'g'))`;
  return and(...demandes.map((g) => or(...g.map((m) => sql`${foin} like ${`% ${m}%`}`))));
};

/** Rien que ce que l'écran montre. `shared_by` n'est jamais lu : une signature « Anonyme » le reste jusque dans le navigateur. */
export async function chercherJeux(tx: Tx, f: Filtre & { depuis?: number }): Promise<Biblio> {
  const b = t.libraryItems;
  const ou = and(
    eq(b.status, "publie"),
    eq(t.games.status, "pret"),
    isNull(t.games.deletedAt),
    montrable(tx),
    f.annee ? eq(t.games.grade, Number(f.annee)) : undefined,
    f.matiere ? eq(t.games.subject, f.matiere) : undefined,
    f.mots.trim() ? jeuContient(motsCherches(f.mots), sql`${complet(b.subjectLabel)}, ${complet(b.authorLabel)}`) : undefined,
  );
  const [n] = await tx.select({ n: count() }).from(b).innerJoin(t.games, eq(t.games.id, b.gameId)).where(ou);
  const jeux = await tx
    .select({ id: t.games.id, titre: t.games.title, modele: t.games.templateSlug, sujet: b.subjectLabel, auteur: b.authorLabel })
    .from(b)
    .innerJoin(t.games, eq(t.games.id, b.gameId))
    .where(ou)
    .orderBy(desc(b.publishedAt), asc(t.games.title), asc(b.id))
    .limit(PAR_PAGE)
    .offset(f.depuis ?? 0);
  return { jeux: jeux.map((j) => ({ ...j, modele: j.modele as Modele })), total: n?.n ?? 0 };
}

export async function bibliotheque(tx: Tx, qui: Qui, classes: readonly MaClasse[], envoye: boolean): Promise<BiblioVue> {
  const filtre: Filtre = { mots: "", annee: classes[0]?.annee ? String(classes[0].annee) : "", matiere: "" };
  const miens = await tx.select({ id: t.games.id, titre: t.games.title, etat: t.libraryItems.status }).from(t.libraryItems).innerJoin(t.games, eq(t.games.id, t.libraryItems.gameId)).where(and(eq(t.libraryItems.sharedBy, qui.userId), inArray(t.libraryItems.status, ["en_attente", "correction"]), isNull(t.games.deletedAt)));
  return { biblio: await chercherJeux(tx, filtre), filtre, envoye, miens: { attente: miens.filter((m) => m.etat === "en_attente").length, aCorriger: miens.filter((m) => m.etat === "correction").map(({ id, titre }) => ({ id, titre })) } };
}

// ---------------------------------------------------------------- Partager

/** « Mélanie Gagnon » donne « Mélanie G. ». Le nom entier ne sort jamais du compte. */
export function signature(nom: string): string {
  const m = nom.trim().split(/\s+/);
  const initiale = m.length > 1 ? m.at(-1)!.charAt(0).toLocaleUpperCase("fr-CA") : "";
  return initiale ? `${m[0]} ${initiale}.` : (m[0] ?? "");
}
/** États d'où un jeu peut (re)partir en relecture. */
const REPART = ["correction", "refuse", "retire"] as const;

export const monJeu = async (tx: Tx, id: string, qui: Pick<Qui, "userId">): Promise<boolean> => (await tx.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.id, id), eq(t.games.ownerId, qui.userId), isNull(t.games.deletedAt)))).length > 0;
/** Déjà montré à d'autres, ou en route. Un tel jeu ne se modifie plus sur place : le contenu relu doit rester celui qu'on voit. */
export const estPartage = async (tx: Tx, jeu: string): Promise<boolean> => (await tx.select({ id: t.libraryItems.id }).from(t.libraryItems).where(and(eq(t.libraryItems.gameId, jeu), inArray(t.libraryItems.status, ["en_attente", "publie"])))).length > 0;

export async function formulairePartage(tx: Tx, qui: Qui, voulu: string | undefined): Promise<PartageVue> {
  const b = t.libraryItems;
  const jeux = await tx
    .select({
      id: t.games.id,
      titre: t.games.title,
      but: b.purpose,
      remarque: sql<string | null>`(select r.comment from ${t.reviews} r where r.library_item_id = ${complet(b.id)} order by r.created_at desc limit 1)`,
    })
    .from(t.games)
    .leftJoin(b, eq(b.gameId, t.games.id))
    .where(and(eq(t.games.ownerId, qui.userId), eq(t.games.status, "pret"), isNull(t.games.deletedAt), montrable(tx), or(isNull(b.id), inArray(b.status, [...REPART]))))
    .orderBy(desc(t.games.updatedAt), asc(t.games.title))
    .limit(150);
  const jeu = jeux.find((j) => j.id === voulu) ?? jeux[0];
  return {
    jeux: jeux.map((j) => ({ id: j.id, titre: j.titre, but: j.but ?? undefined, remarque: j.remarque ?? undefined })),
    signature: signature(qui.nom),
    // Les deux cases sont toujours vides au départ : c'est une promesse, pas un réglage.
    depart: { jeu: jeu?.id ?? "", but: jeu?.but ?? "", droit: false, sansEleve: false },
  };
}

export async function partager(tx: Tx, qui: Qui, d: { jeu: string; but: string; signature: "nom" | "anonyme" }): Promise<"envoye" | "deja"> {
  const [g] = await tx.select({ matiere: t.games.subject, annee: t.games.grade }).from(t.games).where(and(eq(t.games.id, d.jeu), eq(t.games.ownerId, qui.userId), eq(t.games.status, "pret"), montrable(tx)));
  if (!g) throw new Error("Jeu à partager introuvable");
  const b = t.libraryItems;
  const matiere = texte("commun.matiere", { m: g.matiere });
  const l = { sharedBy: qui.userId, authorLabel: d.signature === "anonyme" ? texte("PrfPartage.anonyme") : signature(qui.nom), purpose: d.but, subjectLabel: g.annee ? `${matiere}, ${texte("commun.annee", { n: g.annee })}` : matiere, status: "en_attente" as const, submittedAt: new Date(), publishedAt: null };
  const [deja] = await tx.select({ id: b.id, etat: b.status }).from(b).where(eq(b.gameId, d.jeu));
  if (!deja) {
    // Deux envois en même temps : le second ne trouve rien à ajouter.
    const r = await tx.insert(b).values({ gameId: d.jeu, ...l }).onConflictDoNothing().returning({ id: b.id });
    return r.length ? "envoye" : "deja";
  }
  const r = await tx.update(b).set(l).where(and(eq(b.id, deja.id), inArray(b.status, [...REPART]))).returning({ id: b.id });
  return r.length ? "envoye" : "deja";
}
