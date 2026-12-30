import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { NomTrouve } from "@/ecrans/ia/contrats";
import { sansAccents } from "@/jeux/contenu/modeles";
import { t, type Tx } from "@/server/db";

// Aucun nom d'élève ne part vers l'IA. Le dépôt s'arrête et montre où. Ce qui est trouvé reste à l'écran de l'enseignant : ni journal, ni base.

const COURRIEL = /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)+/gu;
const TELEPHONE = /(?<!\d)(?:\+?1[\s.-]?)?\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;
/** « Léa T. » : la forme d'un nom d'élève dans Architect. La lettre seule suivie d'un point, puis la fin ou une suite de phrase. */
const FORME = /(?<![\p{L}\d.])(\p{Lu}\p{Ll}{1,20}(?:-\p{Lu}\p{Ll}{1,20})?)\s(\p{Lu})\.(?!\s?\p{Lu}\.)(?=$|[\s,;:!?)»])/gu;
/** Un titre devant : « Louis XIV », « roi Louis », ne sont pas des élèves, mais « Louis » seul peut l'être. */
const SUITE_CONNUE: Record<string, readonly string[]> = {
  jacques: ["cartier"],
  samuel: ["champlain", "de champlain"],
  louis: ["riel", "joseph papineau", "joliet", "jolliet", "xiv", "xv", "xvi", "hebert", "saint-laurent"],
  marie: ["curie", "rollet", "de l'incarnation", "victorin"],
  marguerite: ["bourgeoys"],
  jeanne: ["mance", "d'arc"],
  jean: ["talon", "cabot", "lesage"],
  paul: ["de chomedey"],
  pierre: ["radisson", "de la verendrye", "elliott trudeau", "laporte"],
  gabriel: ["dumont"],
  laura: ["secord"],
  emily: ["carr"],
  terry: ["fox"],
  alexander: ["graham bell"],
  john: ["macdonald", "cabot", "a. macdonald"],
  etienne: ["brule"],
  charles: ["de gaulle", "darwin", "perrault"],
  victor: ["hugo"],
  isaac: ["newton"],
  albert: ["einstein"],
  roberta: ["bondar"],
  julie: ["payette"],
  david: ["saint-jacques", "thompson"],
  viola: ["desmond"],
  norman: ["bethune"],
};
/** « Saint-Jean », « baie James », « île du Prince-Édouard », « lac Louise » : un lieu, pas un enfant. */
const AVANT_LIEU = /(?:saint|sainte|st|ste|san|baie|ile|iles|lac|mont|fort|port|riviere|ville|cap|detroit|rue|parc|mer|reine|roi|pape|prince|princesse)[\s-](?:de |du |d')?$/;
const APRES_COLLE = /^-\p{L}/u;

export interface Eleves {
  /** Prénoms des élèves, tels qu'écrits à l'école. */
  prenoms: readonly string[];
}
/** Les prénoms à chercher : mes classes, et toute mon école quand j'en ai une. Lu sous le rôle système, rien n'en sort. */
export async function prenomsAutour(systeme: Tx, userId: string): Promise<string[]> {
  const mien = sql`(select ct.class_id from ${t.classTeachers} ct where ct.user_id = ${userId})`;
  const ecole = sql`(select c.id from ${t.classes} c where c.school_id in (select m.school_id from ${t.memberships} m where m.user_id = ${userId} and m.status = 'actif'))`;
  const l = await systeme
    .selectDistinct({ prenom: t.students.firstName })
    .from(t.students)
    .innerJoin(t.enrollments, and(eq(t.enrollments.studentId, t.students.id), isNull(t.enrollments.leftAt)))
    .where(sql`${t.enrollments.classId} in ${mien} or ${t.enrollments.classId} in ${ecole}`);
  return l.map((x) => x.prenom);
}

const extrait = (p: string, debut: number, longueur: number) => {
  const a = Math.max(0, debut - 30);
  const b = Math.min(p.length, debut + longueur + 30);
  return `${a > 0 ? "…" : ""}${p.slice(a, b)}${b < p.length ? "…" : ""}`;
};
/** Comparaison lettre à lettre : enlever les accents d'un texte composé garde sa longueur, sauf « œ » et « æ », laissés tels quels ici. */
const plat = (s: string) => s.normalize("NFC").replace(/[^\p{ASCII}œæŒÆ]/gu, (c) => c.normalize("NFD").replace(/\p{M}/gu, "") || c).toLowerCase();

/** « Jacques » suivi de « Cartier » : un personnage du cours. */
const connu = (prenom: string, apres: string): boolean => {
  const suite = plat(apres.trimStart()).replace(/’/g, "'");
  return SUITE_CONNUE[prenom]?.some((s) => suite.startsWith(s) && !/^\p{L}/u.test(suite.slice(s.length))) ?? false;
};

export function chercherNoms(phrases: readonly string[], eleves: Eleves): NomTrouve[] {
  const r: NomTrouve[] = [];
  const prenoms = new Set(eleves.prenoms.map(sansAccents).filter((p) => p.length >= 2));
  phrases.forEach((p, i) => {
    const ajouter = (genre: NomTrouve["genre"], mot: string, debut: number) => {
      if (!r.some((x) => x.phrase === i + 1 && x.mot === mot)) r.push({ phrase: i + 1, mot, genre, extrait: extrait(p, debut, mot.length) });
    };
    for (const m of p.matchAll(COURRIEL)) ajouter("courriel", m[0], m.index);
    for (const m of p.matchAll(TELEPHONE)) ajouter("telephone", m[0], m.index);
    for (const m of p.matchAll(FORME)) if (!connu(sansAccents(m[1]!), p.slice(m.index + m[1]!.length))) ajouter("forme", m[0], m.index);
    for (const m of p.matchAll(/\p{Lu}[\p{L}\p{M}]*(?:[-'’]\p{Lu}[\p{L}\p{M}]*)*/gu)) {
      // « LEA » en majuscules compte aussi. « Rose est tombée » aussi : mieux vaut un arrêt de trop.
      const cle = sansAccents(m[0]);
      const partie = prenoms.has(cle) ? cle : cle.split(/[-'’]/).length > 1 && prenoms.has(cle.replace(/[-'’]/g, " ")) ? cle : null;
      if (!partie) continue;
      const apres = p.slice(m.index + m[0].length);
      if (connu(partie, apres)) continue;
      if (AVANT_LIEU.test(plat(p.slice(Math.max(0, m.index - 24), m.index)).replace(/’/g, "'"))) continue;
      if (APRES_COLLE.test(apres)) continue;
      ajouter("eleve", m[0], m.index);
    }
  });
  return r;
}
/** Un cours déjà enregistré est relu juste avant chaque envoi : la classe a pu recevoir un nouvel élève. */
export const contientNom = (phrases: readonly string[], eleves: Eleves): boolean => chercherNoms(phrases, eleves).length > 0;
