import "server-only";
import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import type { DonneesImport } from "@/ecrans/ecole/EcoImport/EcoImport";
import { messages } from "@/messages";
import type { QuiAdulte } from "@/server/acces/cadre";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";
import { momentLocal } from "@/server/temps-de-jeu";
import { codeAuHasard, finDesCodes } from "@/server/prof-a/classes";
import { anneeEleve, memeNom, nettoyerInitiale, nettoyerPrenom, NOUVEAU, rapprocher, verifierLignes, type Connu, type Contexte, type LigneImport, type Probleme, type Rapprochement } from "./import";
import { cadreEcole, classesDe, ecoleCourante } from "./lectures";

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "ecole.EcoImport" });

// Import d'une école : lire, montrer, corriger, confirmer. Aucun élève n'est créé avant la confirmation.

/** Un fichier non confirmé disparaît après sept jours, avec ses lignes. */
const JOURS = 7;
const PAQUET = 500;
const paquets = <T>(l: readonly T[]): T[][] => Array.from({ length: Math.ceil(l.length / PAQUET) }, (_, i) => l.slice(i * PAQUET, (i + 1) * PAQUET));

async function enseignantsDe(tx: Tx, ecole: string) {
  const [m, u] = [t.memberships, t.users];
  return tx.select({ id: u.id, nom: u.name }).from(m).innerJoin(u, eq(u.id, m.userId)).where(and(eq(m.schoolId, ecole), eq(m.role, "enseignant"), inArray(m.status, ["actif", "invite"]))).orderBy(asc(u.name));
}
async function contexteDe(tx: Tx, ecole: string): Promise<Contexte> {
  return { classes: await classesDe(tx, ecole), enseignants: (await enseignantsDe(tx, ecole)).map((e) => e.nom) };
}

/**
 * Les élèves de l'école, pour la comparaison. La direction n'a pas le droit de les lire : le serveur compare pour elle,
 * et ne lui montre que la classe actuelle d'un élève qui ressemble à une ligne de son propre fichier.
 */
async function connusDe(ecole: string): Promise<Connu[]> {
  const rentree = `${anneeScolaire(maintenant()).slice(0, 4)}-08-01`;
  const r = await avecSysteme("import d'école sans doublon", (s) =>
    s.execute<{ id: string; prenom: string; initiale: string; annee: number; classe_id: string | null; classe: string | null; cette_annee: boolean }>(sql`
      select s.id, s.first_name as prenom, s.last_initial as initiale, s.grade as annee, i.class_id as classe_id, i.nom as classe, coalesce(i.created_at >= ${rentree}::date, false) as cette_annee
      from students s left join lateral (
        select e.class_id, c.name as nom, e.created_at from enrollments e join classes c on c.id = e.class_id
        where e.student_id = s.id and e.left_at is null and c.school_id = ${ecole}::uuid and c.kind = 'classe' order by c.archived_at is not null, e.created_at desc limit 1) i on true
      where s.erase_by is null and (s.school_id = ${ecole}::uuid or i.class_id is not null) order by s.id`),
  );
  return r.rows.map((x) => ({ id: x.id, prenom: x.prenom, initiale: x.initiale, annee: x.annee, classe: x.classe_id && x.classe ? { id: x.classe_id, nom: x.classe } : null, cetteAnnee: x.cette_annee }));
}
/** Les problèmes du fichier, puis les élèves à reconnaître. */
function examiner(lignes: readonly LigneImport[], contexte: Contexte, connus: readonly Connu[]): { problemes: Map<number, Probleme>; rapprochement: Rapprochement } {
  const problemes = verifierLignes(lignes, contexte);
  const rapprochement = rapprocher(lignes.filter((l) => !problemes.has(l.numero)), contexte, connus);
  for (const n of rapprochement.aChoisir) problemes.set(n, "eleve_connu");
  return { problemes, rapprochement };
}

export async function enregistrerLecture(tx: Tx, qui: QuiAdulte, fichier: string, lignes: readonly LigneImport[]): Promise<string> {
  const ecole = await ecoleCourante(tx, qui);
  const { problemes } = examiner(lignes, await contexteDe(tx, ecole.id), await connusDe(ecole.id));
  // Un nouveau fichier remplace celui qui attendait.
  const anciens = await tx.update(t.imports).set({ status: "annule" }).where(and(eq(t.imports.schoolId, ecole.id), eq(t.imports.status, "a_verifier"))).returning({ id: t.imports.id });
  if (anciens.length) await tx.delete(t.importRows).where(inArray(t.importRows.importId, anciens.map((a) => a.id)));
  const id = uuidV7();
  await tx.insert(t.imports).values({ id, schoolId: ecole.id, createdBy: qui.userId, fileName: fichier, eraseAt: sql`now() + make_interval(days => ${JOURS})` });
  for (const l of paquets(lignes)) await tx.insert(t.importRows).values(l.map((x) => ({ importId: id, lineNumber: x.numero, firstName: x.prenom, lastInitial: x.initiale, className: x.classe, teacherName: x.enseignant, problem: problemes.get(x.numero) ?? null })));
  return id;
}

type Rangee = typeof t.importRows.$inferSelect;
/** La ligne telle qu'elle sera importée : le fichier, plus les corrections. */
const corrigee = (r: Rangee): LigneImport => ({
  numero: r.lineNumber,
  prenom: r.correction?.prenom ? nettoyerPrenom(r.correction.prenom) : r.firstName,
  initiale: r.correction?.initiale ? initialeSaisie(r.correction.initiale, r.firstName) : r.lastInitial,
  classe: r.correction?.classe ?? r.className,
  enseignant: r.teacherName,
  connu: r.correction?.connu,
});
/** « Emma Pe. » et « Pe. » donnent tous deux « Pe. ». */
const initialeSaisie = (s: string, prenom: string) => nettoyerInitiale(prenom && s.trim().toLowerCase().startsWith(`${prenom.toLowerCase()} `) ? s.trim().slice(prenom.length) : s);

const lignesDe = (tx: Tx, id: string) => tx.select().from(t.importRows).where(eq(t.importRows.importId, id)).orderBy(asc(t.importRows.lineNumber));
/** Relit toutes les lignes : corriger une classe peut créer ou régler un doublon plus bas. */
async function reverifier(tx: Tx, ecole: string, id: string): Promise<{ lignes: Rangee[]; rapprochement: Rapprochement }> {
  const lignes = await lignesDe(tx, id);
  const { problemes, rapprochement } = examiner(lignes.map(corrigee), await contexteDe(tx, ecole), await connusDe(ecole));
  for (const r of lignes) {
    const p = problemes.get(r.lineNumber) ?? null;
    if (p === r.problem) continue;
    r.problem = p;
    await tx.update(t.importRows).set({ problem: p }).where(eq(t.importRows.id, r.id));
  }
  return { lignes, rapprochement };
}

export interface Correction {
  import: string;
  ligne: number;
  prenom?: string;
  initiale?: string;
  classe?: string;
  /** Vide : sans enseignant pour le moment. */
  enseignant?: string;
  /** `NOUVEAU`, ou la place de l'élève reconnu, parmi celles proposées. */
  connu?: string;
}
export async function corriger(tx: Tx, qui: QuiAdulte, c: Correction): Promise<"corrigee" | "encore" | "fini"> {
  const ecole = await ecoleCourante(tx, qui);
  const [i] = await tx.select({ statut: t.imports.status }).from(t.imports).where(eq(t.imports.id, c.import)).for("update");
  if (i?.statut !== "a_verifier") return "fini";
  const r = t.importRows;
  const [ligne] = await tx.select().from(r).where(and(eq(r.importId, c.import), eq(r.lineNumber, c.ligne)));
  if (!ligne) return "fini";
  const { prenom, initiale, classe } = c;
  const nouvelle = { ...ligne.correction, ...(prenom ? { prenom: nettoyerPrenom(prenom) } : {}), ...(initiale ? { initiale: initialeSaisie(initiale, ligne.firstName) } : {}), ...(classe ? { classe } : {}), ...(c.connu ? { connu: c.connu } : {}) };
  await tx.update(r).set({ correction: nouvelle, ...(c.enseignant === undefined ? {} : { teacherName: c.enseignant || null }) }).where(eq(r.id, ligne.id));
  const { lignes } = await reverifier(tx, ecole.id, c.import);
  return lignes.find((x) => x.id === ligne.id)?.problem ? "encore" : "corrigee";
}

export type ResultatImport = { etat: "importe"; ajoutes: number; deplaces: number; deja: number; ignores: number; classes: number } | { etat: "fini" };
/** Tout ou rien. Relancer le même fichier n'ajoute personne deux fois. Un élève désigné par la direction change de classe et garde son compte. */
export async function confirmer(tx: Tx, qui: QuiAdulte, id: string): Promise<ResultatImport> {
  const ecole = await ecoleCourante(tx, qui);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`import:${ecole.id}`}))`);
  const pris = await tx.update(t.imports).set({ status: "importe", importedAt: new Date() }).where(and(eq(t.imports.id, id), eq(t.imports.status, "a_verifier"))).returning({ id: t.imports.id });
  if (!pris.length) return { etat: "fini" };
  // Les classes et les enseignants ont pu changer depuis la lecture.
  const { lignes: toutes, rapprochement } = await reverifier(tx, ecole.id, id);
  const contexte = await contexteDe(tx, ecole.id);
  const bonnes = toutes.filter((r) => !r.problem).map(corrigee);
  const connues = await classesDe(tx, ecole.id);
  const classeId = (nom: string) => connues.find((c) => memeNom(c.nom, nom))?.id;
  const annee = (nom: string) => anneeEleve(nom, contexte)!;
  let creees = 0;
  for (const l of bonnes) {
    if (classeId(l.classe)) continue;
    const c = { id: uuidV7(), nom: l.classe, annee: annee(l.classe) };
    // Sans auteur : la direction voit des comptes, elle ne devient pas l'enseignante de la classe.
    await tx.insert(t.classes).values({ id: c.id, schoolId: ecole.id, name: c.nom, grade: c.annee, schoolYear: anneeScolaire(maintenant()), program: ecole.province === "ON" || ecole.province === "NB" || ecole.province === "QC" ? ecole.province : "autre", createdBy: null });
    connues.push(c);
    creees++;
  }
  const profs = await enseignantsDe(tx, ecole.id);
  const liens = new Map<string, { classId: string; userId: string }>();
  for (const l of bonnes) {
    const p = l.enseignant ? profs.find((x) => memeNom(x.nom, l.enseignant!)) : undefined;
    const c = classeId(l.classe)!;
    if (p) liens.set(`${c}${p.id}`, { classId: c, userId: p.id });
  }
  if (liens.size) await tx.insert(t.classTeachers).values([...liens.values()]).onConflictDoNothing();
  for (const id of new Set(bonnes.map((l) => classeId(l.classe)!))) await ouvrirCode(tx, id);
  const nouveaux = bonnes.filter((l) => !rapprochement.deja.has(l.numero) && !rapprochement.reconnus.has(l.numero)).map((l) => ({ ...l, id: uuidV7(), classe: classeId(l.classe)!, annee: annee(l.classe) }));
  let deplaces = 0;
  for (const l of bonnes) {
    const c = rapprochement.reconnus.get(l.numero);
    if (!c) continue;
    const fait = await tx.execute<{ ok: boolean }>(sql`select app.changer_de_classe(${c.id}::uuid, ${classeId(l.classe)!}::uuid, ${annee(l.classe)}::smallint) as ok`);
    if (!fait.rows[0]?.ok) throw new Error("Un élève reconnu n'est plus dans l'école");
    deplaces++;
  }
  for (const p of paquets(nouveaux)) {
    await tx.insert(t.students).values(p.map((l) => ({ id: l.id, firstName: l.prenom, lastInitial: l.initiale, grade: l.annee, schoolId: ecole.id, origin: "import" as const, createdBy: qui.userId })));
    await tx.insert(t.enrollments).values(p.map((l) => ({ classId: l.classe, studentId: l.id })));
  }
  await tx.delete(t.importRows).where(eq(t.importRows.importId, id));
  return { etat: "importe", ajoutes: nouveaux.length, deplaces, deja: bonnes.length - nouveaux.length - deplaces, ignores: toutes.length - bonnes.length, classes: creees };
}
/** Une classe touchée par l'import a un code valide, comme une classe créée par son enseignant. La direction ne le lit pas : l'enseignant le montre. */
async function ouvrirCode(tx: Tx, classe: string): Promise<void> {
  for (let essai = 0; essai < 8; essai++) {
    const r = await tx.execute<{ ok: boolean }>(sql`select app.ouvrir_code_classe(${classe}::uuid, ${codeAuHasard()}, ${finDesCodes().toISOString()}::timestamptz) as ok`);
    if (r.rows[0]?.ok) return;
  }
  throw new Error("Aucun code libre");
}
/** Annuler efface les lignes tout de suite. */
export async function annuler(tx: Tx, id: string): Promise<void> {
  await tx.update(t.imports).set({ status: "annule" }).where(and(eq(t.imports.id, id), eq(t.imports.status, "a_verifier")));
  await tx.delete(t.importRows).where(eq(t.importRows.importId, id));
}

/** « 2026-2027 ». La nouvelle année commence en août. */
export function anneeScolaire(d: Date): string {
  const { jour } = momentLocal(d);
  const debut = Number(jour.slice(0, 4)) - (Number(jour.slice(5, 7)) < 8 ? 1 : 0);
  return `${debut}-${debut + 1}`;
}

const MONTREES = 100;
export async function lireImport(tx: Tx, qui: QuiAdulte, id: string): Promise<DonneesImport> {
  const ecole = await ecoleCourante(tx, qui);
  const r = t.importRows;
  const [i] = await tx.select({ fichier: t.imports.fileName, statut: t.imports.status }).from(t.imports).where(eq(t.imports.id, id));
  const [n] = await tx.select({ total: sql<number>`count(*)::int`, faux: sql<number>`count(${r.problem})::int` }).from(r).where(eq(r.importId, id));
  const lignes = await tx.select().from(r).where(and(eq(r.importId, id), or(isNotNull(r.problem), isNotNull(r.correction)))).orderBy(sql`${r.problem} is null`, asc(r.lineNumber)).limit(MONTREES);
  const contexte = await contexteDe(tx, ecole.id);
  const { classes, enseignants } = contexte;
  // Les places se relisent seulement s'il y a un élève à reconnaître.
  const choix = lignes.some((x) => x.problem === "eleve_connu") ? examiner((await lignesDe(tx, id)).map(corrigee), contexte, await connusDe(ecole.id)).rapprochement.choix : new Map<number, never[]>();
  const nomDuChoix = (c: string | null) => (c ? texte("memeEleve", { classe: c }) : texte("memeEleveSansClasse"));
  return {
    ...cadreEcole(qui),
    id,
    fichier: i?.fichier ?? "",
    ouvert: i?.statut === "a_verifier",
    pretes: (n?.total ?? 0) - (n?.faux ?? 0),
    aCorriger: n?.faux ?? 0,
    lignes: lignes.map((x) => {
      const c = corrigee(x);
      const nom = `${c.prenom} ${c.initiale}`.trim();
      const montre = { prenom_manquant: c.classe, classe_inconnue: c.classe, enseignant_inconnu: c.enseignant ?? "", doublon: nom, eleve_connu: [nom, c.classe].filter(Boolean).join(", ") };
      return { numero: x.lineNumber, probleme: x.problem, montre: x.problem ? montre[x.problem] : [nom, c.classe].filter(Boolean).join(", "), depart: "", ...(x.problem === "eleve_connu" ? { choix: [...(choix.get(x.lineNumber) ?? []).map((k) => ({ valeur: k.valeur, nom: nomDuChoix(k.classe) })), { valeur: NOUVEAU, nom: texte("autreEleve") }] } : {}) };
    }),
    autres: (n?.faux ?? 0) - lignes.filter((x) => x.problem).length,
    classes: classes.map((c) => c.nom),
    enseignants: [...enseignants],
  };
}
