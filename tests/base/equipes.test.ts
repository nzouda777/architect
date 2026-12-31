import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { EtatPartie } from "@/jeux/partie";
import type { VueEnquete } from "@/jeux/enquete/regles";
import { direPhrase } from "@/server/actions/equipe";
import { enregistrerEquipes } from "@/server/actions/equipes-classe";
import { jouer, ouvrir } from "@/server/actions/jeux";
import { POST as presence } from "@/app/eleve/equipes/[id]/presence/route";
import { avecEleve, t } from "@/server/db";
import { dites, etatEquipe, monEquipe } from "@/server/jeux/equipes";
import { lireIntro } from "@/server/jeux/parties";
import { equipe as formee } from "../acces/equipes";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let ana: Visiteur;
let cleo: Visiteur;
let ben: Visiteur;
let equipe: string;
let enquete: string;
let solution: string;
let indices: string[];

beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  [ana, cleo, ben] = [(await eleveConnecte(m.ana)).v, (await eleveConnecte(m.cleo)).v, (await eleveConnecte(m.ben)).v];
  const [g] = await p.db.select({ id: t.teams.gameId }).from(t.teams).where(eq(t.teams.id, await formee(m, "ana")));
  enquete = g!.id!;
  const l = await p.db.select({ texte: t.gameItems.prompt, r: t.gameItems.answer }).from(t.gameItems).innerJoin(t.gameVersions, eq(t.gameVersions.id, t.gameItems.gameVersionId)).where(eq(t.gameVersions.gameId, enquete)).orderBy(t.gameItems.position);
  solution = String(l[0]!.r);
  indices = l.map((x) => x.texte);
});
beforeEach(async () => {
  await p.db.delete(t.rateLimits);
  await p.db.delete(t.teams).where(eq(t.teams.classId, m.classeA));
  equipe = await formee(m, "ana");
});
afterAll(() => p.fermer());

const etat = async (v: Visiteur, corps: object = {}) => {
  const r = await v.route(presence, { methode: "POST", corps, params: { id: equipe } });
  return { code: r.status, corps: (await r.json()) as Awaited<ReturnType<typeof etatEquipe>> };
};
const partie = async (v: Visiteur) => {
  const r = await v.action(ouvrir, { modele: "enquete", equipe });
  if (r.reponse?.etat !== "ok") throw new Error(JSON.stringify(r));
  return r.reponse.donnees as EtatPartie;
};
/** À la vitesse d'une main : le serveur dit combien attendre. */
async function geste(v: Visiteur, x: EtatPartie, g: object): Promise<EtatPartie & { attendre?: number }> {
  for (;;) {
    const r = await v.action(jouer, { partie: x.partie, seq: x.seq, geste: g });
    if (r.reponse?.etat !== "ok") throw new Error(JSON.stringify(r));
    const d = r.reponse.donnees as EtatPartie & { attendre?: number };
    if ((d.etat as string) !== "trop_vite") return d;
    await new Promise((s) => setTimeout(s, d.attendre! + 5));
  }
}
/** Les rangs d'indices de chacun, d'après ce que le serveur montre à Ana. */
const mesRangs = async (x: EtatPartie) => {
  const ordre = [...x.equipe!.membres].sort((a, b) => (a.membre < b.membre ? -1 : 1));
  return indices.map((_, k) => k).filter((k) => ordre[k % ordre.length]!.moi);
};
const vue = (x: EtatPartie) => x.vue as VueEnquete;

describe("enquête en équipe", () => {
  it("deux élèves ouvrent chacun leurs indices, voient ceux de l'autre, et gagnent chacun leurs points", async () => {
    await Promise.all([etat(ana), etat(cleo)]);
    let [a, c] = [await partie(ana), await partie(cleo)];
    const [ra, rc] = [await mesRangs(a), await mesRangs(c)];
    expect([...ra, ...rc].sort()).toEqual([0, 1, 2, 3]);
    // L'indice d'un camarade présent ne s'ouvre pas à sa place, et son texte ne part pas au navigateur.
    expect((await geste(ana, a, { indice: rc[0] })).etat).toBe("impossible");
    expect(vue(a).indices.every((x) => x === null)).toBe(true);
    // En même temps, chacun les siens.
    [a, c] = await Promise.all([geste(ana, a, { indice: ra[0] }), geste(cleo, c, { indice: rc[0] })]);
    [a, c] = await Promise.all([geste(ana, a, { indice: ra[1] }), geste(cleo, c, { indice: rc[1] })]);
    expect((await etat(ana)).corps.membres.find((x) => !x.moi)!.ouverts).toEqual(rc);
    // Puis ceux de l'autre.
    for (const k of rc) a = await geste(ana, a, { indice: k });
    for (const k of ra) c = await geste(cleo, c, { indice: k });
    [a, c] = await Promise.all([geste(ana, a, { accuser: solution }), geste(cleo, c, { accuser: solution })]);
    expect([a.etat, c.etat, a.points, c.points]).toEqual(["finie", "finie", 40, 40]);
    const l = await p.db.select().from(t.attempts).where(eq(t.attempts.teamId, equipe));
    expect(l.map((x) => [x.mode, x.context, x.classId, x.status, x.points])).toEqual(Array(2).fill(["equipe", "classe", m.classeA, "terminee", 40]));
  });
  it("un camarade qui part, ou qui n'est jamais venu, ne bloque personne", async () => {
    await Promise.all([etat(ana), etat(cleo)]);
    let a = await partie(ana);
    const autres = [0, 1, 2, 3].filter((k) => k % 2 !== (a.equipe!.membres.find((x) => x.moi)!.membre < a.equipe!.membres.find((x) => !x.moi)!.membre ? 0 : 1));
    expect((await geste(ana, a, { indice: autres[0] })).etat).toBe("impossible");
    // Cléo ferme sa tablette.
    await etat(cleo, { parti: true });
    for (const k of [0, 1, 2, 3]) a = await geste(ana, a, { indice: k });
    expect((await geste(ana, a, { accuser: solution })).etat).toBe("finie");
  });
  it("sans signe depuis longtemps, un camarade est absent, même s'il n'a rien dit", async () => {
    await Promise.all([etat(ana), etat(cleo)]);
    expect((await etat(ana)).corps.membres.map((x) => x.la)).toEqual([true, true]);
    await p.db.update(t.teamMembers).set({ readyAt: new Date(Date.now() - 10 * 60_000) }).where(and(eq(t.teamMembers.teamId, equipe), eq(t.teamMembers.studentId, m.cleo)));
    expect((await etat(ana)).corps.membres.map((x) => x.la)).toEqual([true, false]);
  });
  it("reprendre rend la même partie ; seul et en équipe restent deux parties", async () => {
    const a = await partie(ana);
    expect((await partie(ana)).partie).toBe(a.partie);
    const seul = await ana.action(ouvrir, { modele: "enquete" });
    expect(seul.reponse?.etat === "ok" && (seul.reponse.donnees as EtatPartie).partie).not.toBe(a.partie);
    const intro = await avecEleve(m.ana, (tx) => lireIntro(tx, { eleveId: m.ana }, { modele: "enquete" }));
    expect(intro).toMatchObject({ etat: "pret", intro: { equipe } });
  });
});

describe("jamais un inconnu", () => {
  it("un élève d'une autre classe ne voit, n'écrit et ne joue rien", async () => {
    expect((await ben.action(direPhrase, { equipe, phrase: "idee" })).reponse).toEqual({ etat: "refuse" });
    expect((await etat(ben)).code).toBe(404);
    expect((await ben.action(ouvrir, { modele: "enquete", equipe })).reponse).toMatchObject({ donnees: { etat: "absent" } });
    expect(await avecEleve(m.ben, (tx) => etatEquipe(tx, equipe))).toEqual({ membres: [], dites: [] });
  });
  it("un élève parti de la classe n'entre plus dans l'équipe", async () => {
    const ici = and(eq(t.enrollments.classId, m.classeA), eq(t.enrollments.studentId, m.cleo));
    await p.db.update(t.enrollments).set({ leftAt: new Date() }).where(ici);
    try {
      expect(await avecEleve(m.cleo, (tx) => monEquipe(tx, equipe, { eleveId: m.cleo }))).toBe(false);
      expect((await etat(cleo)).code).toBe(404);
      expect((await cleo.action(ouvrir, { modele: "enquete", equipe })).reponse).toMatchObject({ donnees: { etat: "absent" } });
    } finally {
      await p.db.update(t.enrollments).set({ leftAt: null }).where(ici);
    }
  });
  it("aucun identifiant d'élève ne part au navigateur", async () => {
    const texte = JSON.stringify((await etat(ana)).corps) + JSON.stringify(await partie(ana));
    for (const x of [m.ana, m.cleo]) expect(texte).not.toContain(x);
  });
});

describe("phrases prêtes", () => {
  it("une phrase de la liste passe ; un texte, une clé inconnue ou un champ de plus, non", async () => {
    expect((await ana.action(direPhrase, { equipe, phrase: "idee" })).reponse).toMatchObject({ donnees: { etat: "dite" } });
    expect((await ana.action(direPhrase, { equipe, phrase: "Tu es nul" })).reponse).toMatchObject({ donnees: { etat: "inconnue" } });
    expect((await ana.action(direPhrase, { equipe, phrase: "idee", texte: "Tu es nul" })).reponse).toMatchObject({ etat: "invalide" });
    expect((await avecEleve(m.cleo, (tx) => dites(tx, equipe))).map((d) => d.phrase)).toEqual(["J'ai une idée"]);
  });
  it("dix touchers en même temps n'en envoient qu'une", async () => {
    const r = await Promise.all(Array.from({ length: 10 }, () => ana.copie().action(direPhrase, { equipe, phrase: "on-y-va" })));
    expect(r.filter((x) => x.reponse?.etat === "ok" && x.reponse.donnees.etat === "dite")).toHaveLength(1);
  });
});

describe("former les équipes", () => {
  it("l'enseignante place ses élèves ; une équipe inchangée est gardée ; un élève d'ailleurs est refusé", async () => {
    const anne = await adulteConnecte(m.courriel("anne"));
    const placer = (places: { eleve: string; equipe: number }[], jeu = enquete) => anne.action(enregistrerEquipes, { classe: m.classeA, jeu, places });
    const deux = [m.ana, m.cleo].map((eleve) => ({ eleve, equipe: 3 }));
    expect((await placer(deux)).reponse).toMatchObject({ donnees: { etat: "forme", equipes: 1 } });
    expect((await p.db.select().from(t.teams).where(eq(t.teams.classId, m.classeA))).map((x) => x.id)).toEqual([equipe]);
    expect((await placer([{ eleve: m.ana, equipe: 1 }])).reponse).toMatchObject({ donnees: { etat: "taille" } });
    expect((await placer([...deux, { eleve: m.ben, equipe: 3 }])).reponse).toMatchObject({ donnees: { etat: "eleve" } });
    expect((await placer([deux[0]!, deux[0]!])).reponse).toMatchObject({ donnees: { etat: "eleve" } });
    expect((await placer(deux, m.jeu)).reponse).toMatchObject({ donnees: { etat: "jeu" } });
    expect((await placer([])).reponse).toMatchObject({ donnees: { etat: "forme", equipes: 0 } });
    expect(await p.db.select().from(t.teams).where(eq(t.teams.classId, m.classeA))).toHaveLength(0);
  });
  it("deux enregistrements en même temps ne mettent pas un élève dans deux équipes", async () => {
    const anne = await adulteConnecte(m.courriel("anne"));
    await p.db.delete(t.teams).where(eq(t.teams.classId, m.classeA));
    const places = [m.ana, m.cleo].map((eleve) => ({ eleve, equipe: 1 }));
    await Promise.all(Array.from({ length: 5 }, () => anne.copie().action(enregistrerEquipes, { classe: m.classeA, jeu: enquete, places })));
    expect(await p.db.select().from(t.teamMembers).where(eq(t.teamMembers.classId, m.classeA))).toHaveLength(2);
  });
});
