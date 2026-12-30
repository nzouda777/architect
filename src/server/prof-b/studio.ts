import "server-only";
import { and, asc, desc, eq, isNull, max } from "drizzle-orm";
import { MATIERES, type Matiere } from "@/ecrans/prof-b/contrats";
import type { StudioVue } from "@/ecrans/prof-b/Studio/Studio";
import { MODELES_STUDIO, type LigneStudio, type ModeleStudio } from "@/jeux/contenu/modeles";
import { SCHEMAS } from "@/jeux/contenu/schemas";
import { construire, relire } from "@/jeux/contenu/studio";
import { t, uuidV7, type Tx } from "@/server/db";
import { estActif, modelesActifs } from "@/server/modeles";
import { courte, type MaClasse, type Qui } from "@/server/prof-a/commun";
import { reponseLue } from "@/server/reponses";
import { estPartage } from "./biblio";

const estStudio = (m: string): m is ModeleStudio => (MODELES_STUDIO as readonly string[]).includes(m);
const LIGNES_VIDES = 4;
/** Durée annoncée : environ quarante secondes par ligne. */
const minutes = (lignes: number) => Math.max(2, Math.round((lignes * 40) / 60));

export async function ouvrirStudio(tx: Tx, qui: Qui, classe: MaClasse | undefined, jeu: string | undefined): Promise<StudioVue | null> {
  const actifs = await modelesActifs(tx);
  const modeles = MODELES_STUDIO.filter((m) => actifs.includes(m));
  const base = { classe: classe ? courte(classe) : null, modeles };
  if (!jeu) return { ...base, jeu: null, modele: modeles[0] ?? "paires", titre: "", matiere: "francais", lignes: Array.from({ length: LIGNES_VIDES }, () => ({ mot: "", indice: "" })) };
  const [g] = await tx.select({ titre: t.games.title, modele: t.games.templateSlug, matiere: t.games.subject }).from(t.games).where(and(eq(t.games.id, jeu), eq(t.games.ownerId, qui.userId), isNull(t.games.deletedAt)));
  if (!g || !estStudio(g.modele)) return null;
  const [v] = await tx.select({ id: t.gameVersions.id }).from(t.gameVersions).where(eq(t.gameVersions.gameId, jeu)).orderBy(desc(t.gameVersions.version)).limit(1);
  const l = v ? await tx.select({ prompt: t.gameItems.prompt, answer: reponseLue }).from(t.gameItems).where(eq(t.gameItems.gameVersionId, v.id)).orderBy(asc(t.gameItems.position)) : [];
  const lignes = relire(g.modele, l.map((x) => ({ prompt: x.prompt, answer: typeof x.answer === "string" ? x.answer : "" })));
  return { ...base, jeu, modele: g.modele, titre: g.titre, matiere: MATIERES.includes(g.matiere) ? g.matiere : "francais", lignes };
}

export interface JeuVoulu {
  jeu: string | null;
  modele: ModeleStudio;
  titre: string;
  matiere: Matiere;
  annee: number | null;
  lignes: LigneStudio[];
}
/**
 * Enregistre un jeu fait à la main. L'enseignant l'a écrit lui-même : sa version est validée par lui.
 * Un jeu rouvert reçoit une nouvelle version ; les parties déjà jouées gardent la leur. S'il est dans la bibliothèque,
 * c'est un nouveau jeu : rien de ce que les autres voient ne change sans relecture. `null` : ce modèle est retiré.
 */
export async function garder(tx: Tx, qui: Qui, d: JeuVoulu): Promise<string | null> {
  if (!(await estActif(tx, d.modele))) return null;
  const [modele] = await tx.select({ id: t.gameTemplateVersions.id }).from(t.gameTemplateVersions).where(and(eq(t.gameTemplateVersions.templateSlug, d.modele), eq(t.gameTemplateVersions.status, "en_service")));
  const [ancien] = d.jeu ? await tx.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.id, d.jeu), eq(t.games.ownerId, qui.userId), eq(t.games.templateSlug, d.modele), isNull(t.games.deletedAt))).for("update") : [];
  const garde = ancien && !(await estPartage(tx, ancien.id)) ? ancien.id : null;
  const id = garde ?? uuidV7();
  // Le contenu passe par le schéma de son modèle juste avant la base, même s'il vient d'être construit ici.
  const { contenu, lignes } = SCHEMAS[d.modele].parse(construire(d.modele, d.lignes, id));
  const g = { title: d.titre, subject: d.matiere, grade: d.annee, minutes: minutes(lignes.length), updatedAt: new Date() };
  if (garde) await tx.update(t.games).set(g).where(eq(t.games.id, garde));
  else await tx.insert(t.games).values({ id, ownerId: qui.userId, templateSlug: d.modele, origin: "manuel", status: "pret", ...g });
  const [n] = await tx.select({ n: max(t.gameVersions.version) }).from(t.gameVersions).where(eq(t.gameVersions.gameId, id));
  const version = uuidV7();
  await tx.insert(t.gameVersions).values({ id: version, gameId: id, version: (n?.n ?? 0) + 1, templateVersionId: modele?.id ?? null, content: contenu, validatedBy: qui.userId, validatedAt: new Date() });
  await tx.insert(t.gameItems).values(lignes.map((l, i) => ({ gameVersionId: version, position: i + 1, prompt: l.prompt, answer: l.answer, choices: l.choices ?? null, explanation: l.explanation ?? null, validatedAt: new Date() })));
  return id;
}
