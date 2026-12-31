import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { messages } from "@/messages";
import { melBilan } from "@/ecrans/mel/contenus";
import { adressePage } from "@/server/acces/courriels";
import { mettreEnFile, viderFile } from "@/server/courrier/file";
import { signature } from "@/server/courrier/habits";
import { poster } from "@/server/courrier/poster";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { decalerJour, instantLocal, lundiDe, momentLocal } from "@/server/temps-de-jeu";
import { jouer } from "./cadre";
import { ACQUIS, lireReponses, QUESTIONS_MIN, taux, type Reponses } from "./reponses";

// Le bilan du dimanche soir : un progrès, une difficulté, une activité à faire ensemble. Des comptes sur les vraies réponses, sans IA.
// Rien n'est inventé : sans assez de réponses, le bilan le dit. Une semaine sans jouer ne donne pas de bilan, et aucun reproche.

const texte = createTranslator({ locale: "fr-CA", messages, namespace: "taches.bilans" });
/** 18 h, dimanche, à l'heure de Toronto. */
const HEURE = 18 * 60;
const PAQUET = 200;

/** Le lundi de la semaine à raconter, ou `null` si ce n'est pas encore l'heure. Le soir du dimanche déborde sur le lundi matin, pour un passage en retard. */
export function semaineDuBilan(maintenant: Date): string | null {
  const m = momentLocal(maintenant);
  if (m.semaine === 7) return m.minutes >= HEURE ? lundiDe(maintenant) : null;
  return m.semaine === 1 && m.minutes < 12 * 60 ? decalerJour(m.jour, -7) : null;
}

export interface Contenu {
  goodSkill: string | null;
  goodDetail: string;
  hardSkill: string | null;
  hardDetail: string;
  familyActivity: string;
}
/** La meilleure notion si elle est acquise, la plus fragile si elle ne l'est pas. Jamais la même des deux côtés. */
export function ecrireBilan(reponses: readonly Reponses[]): Contenu {
  const ordre = reponses.filter((r) => r.total >= QUESTIONS_MIN).toSorted((a, b) => taux(b) - taux(a) || b.total - a.total);
  const forte = ordre[0] && taux(ordre[0]) >= ACQUIS ? ordre[0] : null;
  const derniere = ordre.at(-1);
  const faible = derniere && taux(derniere) < ACQUIS ? derniere : null;
  const detail = (r: Reponses) => texte("detail", { justes: r.justes, total: r.total });
  const cle = `activites.${faible?.notion ?? forte?.notion ?? "autre"}` as "activites.autre";
  return {
    goodSkill: forte?.notion ?? null,
    goodDetail: forte ? detail(forte) : texte(ordre.length ? "rienDAcquis" : "tropPeu"),
    hardSkill: faible?.notion ?? null,
    hardDetail: faible ? detail(faible) : texte(ordre.length ? "rienNeResiste" : "tropPeu"),
    familyActivity: texte(texte.has(cle) ? cle : "activites.autre"),
  };
}

async function defisDe(tx: Tx, eleves: readonly string[], debut: Date, fin: Date) {
  const [a, x] = [t.assignments, t.assignmentTargets];
  const l = await tx
    .select({ eleve: x.studentId, faits: sql<number>`count(*) filter (where ${x.completedAt} < ${fin.toISOString()}::timestamptz)::int`, total: sql<number>`count(*)::int` })
    .from(x)
    .innerJoin(a, eq(a.id, x.assignmentId))
    .where(and(inArray(x.studentId, [...eleves]), inArray(a.status, ["ouvert", "termine"]), sql`${a.deletedAt} is null and coalesce(${a.opensAt}, ${a.createdAt}) < ${fin.toISOString()}::timestamptz and coalesce(${a.dueAt}, ${fin.toISOString()}::timestamptz) >= ${debut.toISOString()}::timestamptz`))
    .groupBy(x.studentId);
  return new Map(l.map((d) => [d.eleve, d]));
}

/** Un paquet d'élèves : ceux qui ont joué dans la semaine, avec un accord en cours et un parent, sans bilan pour cette semaine. */
async function ecrirePaquet(semaine: string, apres: string): Promise<{ dernier: string | null; bilans: number; courriels: number }> {
  const [debut, fin] = [instantLocal(semaine, 0), instantLocal(decalerJour(semaine, 7), 0)];
  return avecSysteme("bilans de la semaine", async (tx) => {
    const l = await tx.execute<{ id: string }>(sql`
      select s.id from students s
      where s.id > ${apres}::uuid and s.erase_by is null and exists (select 1 from guardianships g where g.student_id = s.id)
        and coalesce((select c.granted from consents c where c.student_id = s.id and c.scope = 'compte' order by c.signed_at desc, c.id desc limit 1), false)
        and exists (select 1 from attempts a where a.student_id = s.id and a.status = 'terminee' and a.finished_at >= ${debut.toISOString()}::timestamptz and a.finished_at < ${fin.toISOString()}::timestamptz)
      order by s.id limit ${PAQUET}`);
    const eleves = l.rows.map((x) => x.id);
    if (!eleves.length) return { dernier: null, bilans: 0, courriels: 0 };
    const reponses = await lireReponses(tx, eleves, debut, fin, false);
    const defis = await defisDe(tx, eleves, debut, fin);
    const ecrits = await tx
      .insert(t.weeklyReports)
      .values(eleves.map((e) => ({ id: uuidV7(), studentId: e, weekStart: semaine, ...ecrireBilan(reponses.filter((r) => r.eleve === e)), challengesDone: defis.get(e)?.faits ?? 0, challengesTotal: defis.get(e)?.total ?? 0, sentAt: new Date() })))
      .onConflictDoNothing({ target: [t.weeklyReports.studentId, t.weeklyReports.weekStart] })
      .returning({ id: t.weeklyReports.id, eleve: t.weeklyReports.studentId });
    // Le bilan est figé. Les parents d'un bilan déjà écrit sont relus aussi : un passage coupé n'oublie personne, et la clé évite les doublons.
    const tous = await tx.select({ id: t.weeklyReports.id, eleve: t.weeklyReports.studentId }).from(t.weeklyReports).where(and(inArray(t.weeklyReports.studentId, eleves), eq(t.weeklyReports.weekStart, semaine)));
    const parents = await tx
      .select({ eleve: t.guardianships.studentId, personne: t.guardianships.userId })
      .from(t.guardianships)
      .innerJoin(t.users, and(eq(t.users.id, t.guardianships.userId), eq(t.users.status, "actif")))
      .leftJoin(t.userSettings, eq(t.userSettings.userId, t.users.id))
      .where(and(inArray(t.guardianships.studentId, eleves), sql`coalesce(${t.userSettings.emailPreferences} ->> 'bilan', 'true') <> 'false'`));
    const courriels = await mettreEnFile(tx, tous.flatMap((b) => parents.filter((x) => x.eleve === b.eleve).map((x) => ({ gabarit: "bilan", personne: x.personne, objet: b.id, cle: `bilan:${b.id}:${x.personne}` }))));
    return { dernier: eleves.at(-1)!, bilans: ecrits.length, courriels };
  });
}

/** Relit le choix du parent et son lien avec l'enfant au moment d'envoyer. Le courriel ne contient ni prénom ni résultat. */
const envoyerBilans = () =>
  viderFile("bilan", async (c) => {
    const l = await avecSysteme("courriel du bilan", (tx) =>
      tx
        .select({ eleve: t.weeklyReports.studentId, avis: t.userSettings.emailPreferences })
        .from(t.weeklyReports)
        .innerJoin(t.guardianships, and(eq(t.guardianships.studentId, t.weeklyReports.studentId), eq(t.guardianships.userId, c.personne)))
        .leftJoin(t.userSettings, eq(t.userSettings.userId, t.guardianships.userId))
        .where(eq(t.weeklyReports.id, c.objet!)),
    );
    if (!l[0] || l[0].avis?.bilan === false) return null;
    return poster("bilan", c.courriel, melBilan({ detail: null, signature: signature(), adresse: adressePage(`/famille/enfants/${l[0].eleve}/bilan`), arreter: adressePage("/famille/compte") }), c.cle);
  });

/**
 * Tous les passages du dimanche soir. Le premier écrit les bilans, les suivants envoient ce qui reste.
 * Un passage coupé se reprend : les bilans déjà écrits ne changent pas.
 */
export async function faireBilans(maintenant: Date) {
  const semaine = semaineDuBilan(maintenant);
  if (!semaine) return { etat: "trop_tot" as const };
  const r = await jouer("bilans", semaine, async () => {
    const n = { bilans: 0, courriels: 0 };
    let apres: string | null = "00000000-0000-0000-0000-000000000000";
    while (apres) {
      const p: Awaited<ReturnType<typeof ecrirePaquet>> = await ecrirePaquet(semaine, apres);
      n.bilans += p.bilans;
      n.courriels += p.courriels;
      apres = p.dernier;
    }
    return n;
  });
  return { ...r, ...(await envoyerBilans()) };
}
