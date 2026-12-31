import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Accords, Attente, LigneLue } from "@/ecrans/prof-a/PrfEleves/PrfEleves";
import type { CartesVue } from "@/ecrans/prof-a/PrfCartes/PrfCartes";
import { jourCourt } from "@/i18n/dates-prof";
import { melAccord } from "@/ecrans/mel/contenus";
import { adressePage } from "@/server/acces/courriels";
import { nouvelleCarte } from "@/server/acces/eleves";
import { signature } from "@/server/courrier/habits";
import { poster } from "@/server/courrier/poster";
import { t, uuidV7, type Tx } from "@/server/db";
import { verifierCourriel } from "@/server/securite/courriel";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";
import { limiter } from "@/server/securite/limiter";
import { codeActuel } from "./classes";
import { accordActuel, complet, elevesDe, etatReel, nomEleve, type Qui } from "./commun";
import { initialeValide, prenomValide, type EleveLu } from "./liste";

const JOUR = 86_400_000;
const DUREE_DEMANDE = 30 * JOUR;
/** Une relance tous les trois jours au plus, par parent. */
const ENTRE_RELANCES = 3 * JOUR;
export const ELEVES_MAX = 60;

// ---------------------------------------------------------------- Ajout

const cle = (e: { prenom: string; initiale: string }) => `${e.prenom} ${e.initiale}`.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Rien n'est écrit : l'enseignant voit chaque ligne et son état. */
export async function verifier(tx: Tx, classe: string, lus: readonly EleveLu[], annee: number | null): Promise<LigneLue[]> {
  const vus = new Set((await elevesDe(tx, classe)).map(cle));
  let prets = 0;
  return lus.map((e) => {
    const l = { ...e, annee: annee ?? e.annee };
    if (!prenomValide(e.prenom) || !initialeValide(e.initiale)) return { ...l, prenom: e.prenom.slice(0, 40), etat: "prenom_manquant" };
    if (vus.has(cle(e))) return { ...l, etat: "doublon" };
    if (l.annee === null) return { ...l, etat: "annee_manquante" };
    if (prets >= ELEVES_MAX) return { ...l, etat: "trop" };
    vus.add(cle(e));
    prets++;
    return { ...l, etat: "pret" };
  });
}

export async function ajouter(tx: Tx, qui: Qui, classe: { id: string; annee: number | null; ecole: string | null }, eleves: readonly { prenom: string; initiale: string; annee: number | null }[]): Promise<number> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`eleves:${classe.id}`}, 0))`);
  const bons = (await verifier(tx, classe.id, eleves.map((e, i) => ({ ...e, ligne: i + 1 })), classe.annee)).filter((e) => e.etat === "pret");
  if (!bons.length) return 0;
  // Sans `returning` : un élève n'est visible qu'une fois inscrit dans la classe.
  const neufs = bons.map((e) => ({ id: uuidV7(), firstName: e.prenom, lastInitial: e.initiale, grade: e.annee!, schoolId: classe.ecole, origin: "classe" as const, createdBy: qui.userId }));
  await tx.insert(t.students).values(neufs);
  await tx.insert(t.enrollments).values(neufs.map((e) => ({ classId: classe.id, studentId: e.id })));
  // Les défis donnés à toute la classe et pas encore finis valent aussi pour eux.
  const defis = await tx.select({ id: t.assignments.id, status: t.assignments.status, opensAt: t.assignments.opensAt, dueAt: t.assignments.dueAt }).from(t.assignments).where(and(eq(t.assignments.classId, classe.id), eq(t.assignments.audience, "classe"), isNull(t.assignments.deletedAt)));
  const cibles = defis.filter((d) => etatReel(d, new Date()) !== "termine").flatMap((d) => neufs.map((e) => ({ assignmentId: d.id, classId: classe.id, studentId: e.id })));
  if (cibles.length) await tx.insert(t.assignmentTargets).values(cibles);
  return neufs.length;
}

// ---------------------------------------------------------------- Accord des parents

type Demande = { id: string; status: "envoyee" | "acceptee" | "refusee" | "annulee"; courriel: string | null; envoyee: string; relancee: string | null; fin: string };
/** Une ligne par élève sans accord, avec sa dernière demande. L'adresse du parent reste ici : elle n'arrive jamais à l'écran. */
async function sansAccord(tx: Tx, classe: string) {
  const l = await tx
    .select({
      id: t.students.id,
      prenom: t.students.firstName,
      initiale: t.students.lastInitial,
      accord: accordActuel("compte"),
      demande: sql<Demande | null>`(select json_build_object('id', r.id, 'status', r.status, 'courriel', r.parent_email, 'envoyee', r.sent_at, 'relancee', r.last_reminder_at, 'fin', r.expires_at) from ${t.consentRequests} r where r.student_id = ${complet(t.students.id)} and r.status <> 'annulee' order by r.sent_at desc, r.id desc limit 1)`,
    })
    .from(t.students)
    .innerJoin(t.enrollments, and(eq(t.enrollments.studentId, t.students.id), eq(t.enrollments.classId, classe), isNull(t.enrollments.leftAt)))
    .orderBy(asc(t.students.firstName), asc(t.students.lastInitial));
  const lignes = l.filter((e) => e.accord !== true).map((e) => ({ ...e, refuse: e.accord === false || e.demande?.status === "refusee", ouverte: e.demande?.status === "envoyee" ? e.demande : null }));
  return { total: l.length, lignes };
}
type SansAccord = Awaited<ReturnType<typeof sansAccord>>["lignes"][number];
const relancable = (e: SansAccord, maintenant: number) => !e.refuse && e.ouverte?.courriel && Date.parse(e.ouverte.relancee ?? e.ouverte.envoyee) <= maintenant - ENTRE_RELANCES;

export async function accords(tx: Tx, classe: string, maintenant: Date): Promise<Accords> {
  const { total, lignes } = await sansAccord(tx, classe);
  const ORDRE = { enAttente: 0, expiree: 1, aDemander: 2, papier: 3 };
  return {
    total,
    recus: total - lignes.length,
    relancables: lignes.filter((e) => relancable(e, maintenant.getTime())).length,
    lignes: lignes
      .map((e): Attente => {
        const base = { id: e.id, nom: nomEleve(e), prenom: e.prenom };
        const o = e.ouverte;
        if (e.refuse) return { ...base, etat: "papier", detail: { cle: "refusRecu" } };
        if (!o) return { ...base, etat: "aDemander", detail: { cle: "aucuneDemande" } };
        const detail = o.courriel === null ? ({ cle: "feuilleLe", date: jourCourt(new Date(o.envoyee)) } as const) : o.relancee ? ({ cle: "relanceeLe", date: jourCourt(new Date(o.relancee)) } as const) : ({ cle: "envoyeeLe", date: jourCourt(new Date(o.envoyee)) } as const);
        return { ...base, etat: Date.parse(o.fin) <= maintenant.getTime() ? "expiree" : o.courriel === null ? "papier" : "enAttente", detail };
      })
      .sort((a, b) => ORDRE[a.etat] - ORDRE[b.etat] || Number(a.detail.cle === "refusRecu") - Number(b.detail.cle === "refusRecu")),
  };
}
export const nombreSansAccord = async (tx: Tx, classe: string): Promise<number> => (await sansAccord(tx, classe)).lignes.length;

const versionActuelle = async (tx: Tx) => {
  const [v] = await tx.select({ id: t.consentVersions.id }).from(t.consentVersions).where(sql`${t.consentVersions.publishedAt} <= now()`).orderBy(sql`${t.consentVersions.version} desc`).limit(1);
  if (!v) throw new Error("Aucun texte d'accord publié");
  return v.id;
};
const neuve = () => {
  const jeton = nouveauJeton();
  return { jeton, tokenHash: empreinteJeton(jeton), expiresAt: new Date(Date.now() + DUREE_DEMANDE) };
};
type Ensuite = (f: () => Promise<void>) => void;
const adresse = (jeton: string) => adressePage("/accord/ouvrir", jeton);
/** Le parent lit qui lui écrit : le nom de l'enseignant et l'école. Pas celui de l'enfant : cette adresse a été tapée, pas vérifiée. */
const envoyeur = (ensuite: Ensuite, qui: Qui, ecole: string | null) => (courriel: string, jeton: string, cle: string) =>
  ensuite(async () => void (await poster("accordDemande", courriel, melAccord({ qui: qui.nom, nom: qui.nom, ecole, signature: signature(), adresse: adresse(jeton) }), cle)));
const ecoleDe = async (tx: Tx, classe: string): Promise<string | null> => (await tx.select({ nom: t.schools.name }).from(t.classes).innerJoin(t.schools, eq(t.schools.id, t.classes.schoolId)).where(eq(t.classes.id, classe)))[0]?.nom ?? null;

/** Remplace la demande ouverte : un seul lien vivant par élève. */
async function poserDemande(tx: Tx, qui: Qui, classe: string, eleve: string, courriel: string | null) {
  await tx.update(t.consentRequests).set({ status: "annulee", parentEmail: null, requestedBy: qui.userId }).where(and(eq(t.consentRequests.studentId, eleve), eq(t.consentRequests.status, "envoyee")));
  const { jeton, ...n } = neuve();
  const id = uuidV7();
  await tx.insert(t.consentRequests).values({ id, studentId: eleve, classId: classe, versionId: await versionActuelle(tx), requestedBy: qui.userId, parentEmail: courriel, ...n });
  return { id, jeton };
}

export async function demander(tx: Tx, qui: Qui, classe: string, eleve: string, brut: string, ensuite: Ensuite): Promise<{ etat: "envoyee" } | { etat: "deja" } | { etat: "refus"; raison: "invalide" | "temporaire" } | { etat: "bloque"; attendreSecondes: number }> {
  const l = (await sansAccord(tx, classe)).lignes.find((e) => e.id === eleve);
  if (!l || l.refuse) return { etat: "deja" };
  const c = await verifierCourriel(brut);
  if (!c.accepte) return { etat: "refus", raison: c.raison === "temporaire" ? "temporaire" : "invalide" };
  const limite = await limiter("accord.demande", { compte: qui.userId, courriel: c.canonique });
  if (!limite.autorise) return { etat: "bloque", attendreSecondes: limite.attendreSecondes };
  const { id, jeton } = await poserDemande(tx, qui, classe, eleve, c.courriel);
  envoyeur(ensuite, qui, await ecoleDe(tx, classe))(c.courriel, jeton, `accord:${id}`);
  return { etat: "envoyee" };
}

/** Un lien neuf par parent, sinon le premier courriel égaré resterait le seul bon. */
export async function relancer(tx: Tx, qui: Qui, classe: string, ensuite: Ensuite): Promise<{ envoyes: number }> {
  const maintenant = new Date();
  let envoyes = 0;
  const envoyer = envoyeur(ensuite, qui, await ecoleDe(tx, classe));
  for (const e of (await sansAccord(tx, classe)).lignes) {
    if (!relancable(e, maintenant.getTime())) continue;
    const o = e.ouverte!;
    if (!(await limiter("accord.demande", { compte: qui.userId, courriel: o.courriel! })).autorise) continue;
    const { jeton, ...n } = neuve();
    // Relu à l'écriture : deux relances en même temps n'écrivent qu'une fois au parent.
    const fait = await tx
      .update(t.consentRequests)
      .set({ ...n, lastReminderAt: maintenant, requestedBy: qui.userId })
      .where(and(eq(t.consentRequests.id, o.id), eq(t.consentRequests.status, "envoyee"), sql`coalesce(${t.consentRequests.lastReminderAt}, ${t.consentRequests.sentAt}) <= ${new Date(maintenant.getTime() - ENTRE_RELANCES).toISOString()}::timestamptz`))
      .returning({ id: t.consentRequests.id });
    if (!fait.length) continue;
    envoyer(o.courriel!, jeton, `accord:${o.id}:${maintenant.getTime()}`);
    envoyes++;
  }
  return { envoyes };
}

/** Une feuille par élève sans réponse. Un parent joint par courriel garde sa demande, avec un lien neuf. */
export async function feuilles(tx: Tx, qui: Qui, classe: string): Promise<{ id: string; prenom: string; adresse: string }[]> {
  const sortie: { id: string; prenom: string; adresse: string }[] = [];
  for (const e of (await sansAccord(tx, classe)).lignes) {
    if (e.refuse) continue;
    let jeton: string;
    if (e.ouverte?.courriel) {
      const n = neuve();
      jeton = n.jeton;
      await tx.update(t.consentRequests).set({ tokenHash: n.tokenHash, expiresAt: n.expiresAt, requestedBy: qui.userId }).where(eq(t.consentRequests.id, e.ouverte.id));
    } else jeton = (await poserDemande(tx, qui, classe, e.id, null)).jeton;
    sortie.push({ id: e.id, prenom: e.prenom, adresse: adresse(jeton) });
  }
  return sortie;
}

// ---------------------------------------------------------------- Cartes

export async function cartes(tx: Tx, classe: { id: string; nom: string }, eleve?: string): Promise<CartesVue | null> {
  const tous = await elevesDe(tx, classe.id);
  const choisis = eleve ? tous.filter((e) => e.id === eleve) : tous;
  if (eleve && !choisis.length) return null;
  const ids = choisis.map((e) => e.id);
  const deja = ids.length ? await tx.select({ id: t.studentCredentials.studentId }).from(t.studentCredentials).where(and(inArray(t.studentCredentials.studentId, ids), sql`${t.studentCredentials.cardIssuedAt} is not null`)) : [];
  const attente = new Set((await sansAccord(tx, classe.id)).lignes.map((e) => e.id));
  return { classe, code: await codeActuel(tx, classe.id), nombre: choisis.length, eleve, dejaImprimees: deja.length, sansAccord: ids.filter((id) => attente.has(id)).length, cartes: choisis.map(({ id, nom }) => ({ id, nom })) };
}

/** Le jeton ne sort qu'ici, une fois, vers l'écran qui imprime. La base garde son empreinte : l'ancienne carte ne marche plus. */
export async function neuves(tx: Tx, classe: string, eleve: string | undefined): Promise<{ id: string; nom: string; texte: string }[]> {
  const choisis = (await elevesDe(tx, classe)).filter((e) => !eleve || e.id === eleve);
  const le = new Date();
  const sortie: { id: string; nom: string; texte: string }[] = [];
  for (const e of choisis) {
    const c = nouvelleCarte();
    const set = { cardHash: c.empreinte, cardIssuedAt: le };
    await tx.insert(t.studentCredentials).values({ studentId: e.id, ...set }).onConflictDoUpdate({ target: t.studentCredentials.studentId, set });
    sortie.push({ id: e.id, nom: e.nom, texte: c.texte });
  }
  return sortie;
}
