// Relire, régler, vérifier, répondre, annoncer : ce que l'équipe décide, et ce que la base refuse même si le serveur se trompe.
import { and, desc, eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Adulte } from "@/server/acces/identite";
import * as actions from "@/server/actions/administration-b";
import { chercher } from "@/server/actions/admin-listes";
import { garderJeu } from "@/server/actions/prof-b";
import { lireListe, lireRangees, type VueListe } from "@/server/admin/listes";
import { lireAnnonces } from "@/server/admin/annonces";
import { lireRelecture } from "@/server/admin/contenus";
import { lireModele } from "@/server/admin/modeles";
import { lireSupport } from "@/server/admin/support";
import { formulaireTournoiPublic, lireScores } from "@/server/admin/tournois";
import * as courrier from "@/server/courrier";
import { avecAdulte, avecEleve, avecEquipe, t, type Tx } from "@/server/db";
import { uuidV7 } from "@/server/db/uuid";
import { lireMonde } from "@/server/eleve/accueil";
import { chercherMot, lireDefi } from "@/server/eleve/lectures";
import { tableauPropose } from "@/server/prof-a/accueil";
import { jeuSur, jeuxPrets } from "@/server/prof-a/defis";
import { partieOuverte } from "@/server/prof-a/tableau";
import { chercherJeux, formulairePartage } from "@/server/prof-b/biblio";
import { jeuLisible } from "@/server/prof-b/fiches";
import { lireMateriel } from "@/server/prof-b/materiel";
import { chercher as chercherProf } from "@/server/prof-b/recherche";
import { ouvrirStudio } from "@/server/prof-b/studio";
import { annonce, contenu, demande, enBase, inscription, jeuPret } from "./equipe-b";
import { creerMonde, dans, proprietaire, type Monde } from "./monde";
import { adulteConnecte, equipeConnectee } from "./sessions";
import { boite, courrielsDe, type Visiteur } from "./visiteur";

let m: Monde;
let admin: Visiteur;
let relecture: Visiteur;
let support: Visiteur;
const TOUT = { faits: true, niveau: true, droits: true, eleves: true };
const qui = (n: "admin" | "relecture" | "support"): Adulte => ({ userId: m[n], nom: n, courriel: "", sessionId: "", jeton: "", espaces: [], roles: [n === "admin" ? "administration" : n], mfaLe: new Date(), doubleActive: true });
const equipe = <T>(n: "admin" | "relecture" | "support", faire: (tx: Tx) => Promise<T>) => avecEquipe({ userId: m[n] }, faire);
const journalDe = (cible: string) => enBase((db) => db.select().from(t.auditLog).where(eq(t.auditLog.targetId, cible)).orderBy(desc(t.auditLog.createdAt)));
const refusBase = async (p: Promise<unknown>) => {
  const e = await p.then(() => null, (x: unknown) => x);
  for (let x = e; x && typeof x === "object"; x = "cause" in x ? x.cause : undefined) if ("constraint" in x && x.constraint) return x.constraint;
  return e === null ? "accepté" : "autre erreur";
};

beforeAll(async () => {
  const p = await proprietaire();
  m = await creerMonde(p);
  await p.fermer();
  admin = (await equipeConnectee(m.courriel("admin"))).v;
  relecture = (await equipeConnectee(m.courriel("relecture"))).v;
  support = (await equipeConnectee(m.courriel("support"))).v;
}, 60_000);
afterEach(() => vi.restoreAllMocks());

// ---------------------------------------------------------------- Listes

describe("listes", () => {
  const rangees = (vue: VueListe, q = "") => equipe("admin", (tx) => lireRangees(tx, qui("admin"), vue, q));
  it("les contenus : la plus ancienne demande d'abord, un contenu signalé avant tout, et rien de décidé", async () => {
    const [a, b, signale] = [await contenu(m, { titre: `File un ${m.marque}` }), await contenu(m, { titre: `File deux ${m.marque}` }), await contenu(m, { titre: `File trois ${m.marque}`, etat: "publie" })];
    await contenu(m, { titre: `File quatre ${m.marque}`, etat: "publie" });
    await enBase((db) => db.insert(t.reports).values({ targetKind: "bibliotheque", targetId: signale.id, reason: "Une erreur", reportedBy: m.bruno }));
    const l = (await rangees("review", `file un ${m.marque}`)).rangees;
    expect(l.map((r) => r.id)).toEqual([a.id]);
    const toutes = (await rangees("review", m.marque)).rangees;
    expect(toutes.map((r) => r.id)).toEqual([signale.id, a.id, b.id]);
    expect(toutes[0]!.cellules.at(-1)).toEqual({ texte: "Signalé", statut: "alerte" });
    expect(toutes[1]!.cellules.map((c) => c.texte)).toEqual([`File un ${m.marque}`, "anne", "Manuel", "Tout le contenu"]);
  });
  it("les tournois : un par ligne, jamais celui d'une classe, avec ce qu'il reste à vérifier", async () => {
    const [ouvert, fini, classe] = [await inscription(m), await inscription(m, { etat: "termine", check: "ok", finaliste: true }), await inscription(m, { classe: m.classeA })];
    const l = (await rangees("chal")).rangees;
    const controle = (id: string) => l.find((r) => r.id === id)?.cellules.at(-1);
    expect(controle(ouvert.tournoi)).toEqual({ texte: "1 score inhabituel", statut: "alerte" });
    expect(controle(fini.tournoi)).toEqual({ texte: "1 finaliste à valider", statut: "attente" });
    expect(l.some((r) => r.id === classe.tournoi)).toBe(false);
  });
  it("sans mesure de la nuit, un modèle ne dit ni zéro ni pourcentage", async () => {
    const d = await equipe("admin", (tx) => lireListe(tx, qui("admin"), "games"));
    expect(d.contenu.rangees).toHaveLength(13);
    expect(d.contenu.rangees.find((r) => r.id === "mots")?.cellules.slice(2).map((c) => c.texte)).toEqual(["–", "–"]);
    expect(d.contenu.chiffres[0]).toEqual({ valeur: "13", detail: "tous en service" });
  });
  it("la relecture ouvre les contenus, jamais les modèles ni les tournois", async () => {
    const vue = async (v: Visiteur, x: string) => (await v.action(chercher, { vue: x, q: "essai" })).reponse;
    expect(await vue(relecture, "review")).toMatchObject({ etat: "ok", donnees: { etat: "trouve" } });
    for (const x of ["games", "chal"]) for (const v of [relecture, support]) expect(await vue(v, x)).toEqual({ etat: "ok", donnees: { etat: "ferme" } });
    expect(await vue(support, "review")).toEqual({ etat: "ok", donnees: { etat: "ferme" } });
  });
});

// ---------------------------------------------------------------- AdmRelecture

describe("relire un contenu", () => {
  const relire = async (v: Visiteur, c: { id: string; vu: string }, plus: object = {}) => (await v.action(actions.relireContenu, { contenu: c.id, decision: "publie", controles: TOUT, avis: {}, commentaire: "", vu: c.vu, ...plus })).reponse;
  const etat = (id: string) => enBase(async (db) => (await db.select().from(t.libraryItems).where(eq(t.libraryItems.id, id)))[0]!);

  it("publier écrit la relecture, l'état, le journal, et prévient l'auteur ; la signature reste celle qu'il a choisie", async () => {
    const c = await contenu(m);
    const avant = courrielsDe(m.courriel("anne")).length;
    expect(await relire(relecture, c, { avis: { "1": "exact" } })).toEqual({ etat: "ok", donnees: { etat: "fait", decision: "publie", avant: "en_attente" } });
    expect(await etat(c.id)).toMatchObject({ status: "publie", authorLabel: "Anne B.", publishedAt: expect.any(Date) as Date });
    const [r] = await enBase((db) => db.select().from(t.reviews).where(eq(t.reviews.libraryItemId, c.id)));
    expect(r).toMatchObject({ reviewerId: m.relecture, decision: "publie", checklist: TOUT, itemNotes: { "1": "Exact" }, comment: null });
    expect(await journalDe(c.id)).toMatchObject([{ action: "jeu_approuve", actorId: m.relecture, before: { etat: "en_attente" }, after: { etat: "publie" } }]);
    const recu = courrielsDe(m.courriel("anne")).slice(avant);
    expect(recu).toHaveLength(1);
    expect(recu[0]!.sujet).not.toContain("forêt");
    const biblio = await avecAdulte({ userId: m.bruno, espace: "enseignant" }, (tx) => chercherJeux(tx, { mots: "foret", annee: "", matiere: "" }));
    expect(biblio.jeux.find((j) => j.id === c.jeu)?.auteur).toBe("Anne B.");
  });
  it("une correction dit à l'auteur quelle ligne revoir, et reste hors du journal", async () => {
    const c = await contenu(m);
    expect(await relire(admin, c, { decision: "correction", controles: { ...TOUT, faits: false }, avis: { "2": "vague" }, commentaire: "Un indice à préciser." })).toMatchObject({ etat: "ok", donnees: { etat: "fait" } });
    const f = await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => formulairePartage(tx, { userId: m.anne, nom: "Anne" } as never, c.jeu));
    expect(f.jeux.find((j) => j.id === c.jeu)?.remarque).toBe("Un indice à préciser.\n« MOUSSE » : Trop vague");
    expect(JSON.stringify(await journalDe(c.id))).not.toMatch(/MOUSSE|préciser/);
  });
  it("on ne publie ni avec un point manquant, ni avec une ligne fausse ; dire non demande une raison", async () => {
    const c = await contenu(m);
    expect(await relire(admin, c, { controles: { ...TOUT, eleves: false } })).toEqual({ etat: "ok", donnees: { etat: "incomplet" } });
    expect(await relire(admin, c, { avis: { "1": "faux" } })).toEqual({ etat: "ok", donnees: { etat: "incomplet" } });
    expect(await relire(admin, c, { decision: "refuse", commentaire: " " })).toEqual({ etat: "invalide", champs: { commentaire: "commentaire" } });
    expect((await etat(c.id)).status).toBe("en_attente");
    expect(await journalDe(c.id)).toEqual([]);
  });
  it("deux personnes en même temps : une seule décision, et la seconde l'apprend", async () => {
    const c = await contenu(m);
    const r = await Promise.all([relire(admin, c), relire(relecture, c, { decision: "refuse", commentaire: "Hors programme" })]);
    const donnees = r.map((x) => (x?.etat === "ok" ? x.donnees : null));
    expect(donnees.map((d) => d?.etat).sort()).toEqual(["deja", "fait"]);
    expect(donnees.find((d) => d?.etat === "deja")).toMatchObject({ par: donnees[0]?.etat === "fait" ? "admin" : "relecture" });
    expect(await enBase((db) => db.select().from(t.reviews).where(eq(t.reviews.libraryItemId, c.id)))).toHaveLength(1);
    expect(await journalDe(c.id)).toHaveLength(1);
  });
  it("une demande renvoyée depuis n'est pas décidée sans être relue", async () => {
    const c = await contenu(m);
    await enBase((db) => db.update(t.libraryItems).set({ submittedAt: new Date(Date.now() + 1000) }).where(eq(t.libraryItems.id, c.id)));
    expect(await relire(admin, c)).toEqual({ etat: "ok", donnees: { etat: "change" } });
  });
  it("personne ne relit son propre partage ; le support n'y touche pas", async () => {
    const c = await contenu(m, { par: m.admin });
    expect(await relire(admin, c)).toEqual({ etat: "ok", donnees: { etat: "sienne" } });
    expect((await equipe("admin", (tx) => lireRelecture(tx, qui("admin"), c.id))).sienne).toBe(true);
    expect(await relire(support, c)).toEqual({ etat: "refuse" });
  });
  it("un contenu signalé revient à relire ; le garder ferme le signalement", async () => {
    const c = await contenu(m, { etat: "publie" });
    expect(await relire(admin, c)).toMatchObject({ donnees: { etat: "deja" } });
    const [s] = await enBase((db) => db.insert(t.reports).values({ targetKind: "jeu", targetId: c.jeu, reason: "Une date est fausse", reportedBy: m.bruno }).returning({ id: t.reports.id }));
    expect((await equipe("relecture", (tx) => lireRelecture(tx, qui("relecture"), c.id))).signalements).toEqual(["Une date est fausse"]);
    expect(await relire(relecture, c)).toMatchObject({ donnees: { etat: "fait", avant: "publie" } });
    expect((await enBase((db) => db.select().from(t.reports).where(eq(t.reports.id, s!.id))))[0]).toMatchObject({ status: "traite", handledBy: m.relecture });
  });
});

// ---------------------------------------------------------------- AdmModele

describe("régler un modèle", () => {
  const base = { modele: "mots", lettres: "4 à 8", mots: 8, diagonales: false, indice: true, voix: true };
  const regler = async (plus: object) => (await admin.action(actions.reglerModele, { ...base, ...plus })).reponse;
  const versions = () => enBase((db) => db.select().from(t.gameTemplateVersions).where(eq(t.gameTemplateVersions.templateSlug, "mots")).orderBy(t.gameTemplateVersions.version));

  it("un brouillon ne sert à personne ; le mettre en service retire l'ancienne version, et on peut y revenir", async () => {
    const [depart] = await versions();
    expect(await regler({ mode: "service" })).toEqual({ etat: "ok", donnees: { etat: "pareil" } });
    expect(await regler({ mode: "brouillon", mots: 10 })).toMatchObject({ donnees: { etat: "brouillon", version: 2 } });
    expect(await regler({ mode: "brouillon", mots: 12 })).toMatchObject({ donnees: { etat: "brouillon", version: 2 } });
    expect((await versions()).map((v) => v.status)).toEqual(["en_service", "brouillon"]);
    expect(await equipe("admin", (tx) => lireModele(tx, "mots"))).toMatchObject({ version: 1, brouillon: 2, reglages: { mots: 12 } });
    expect(await regler({ mode: "service", mots: 12 })).toMatchObject({ donnees: { etat: "enService", version: 2 } });
    expect((await versions()).map((v) => [v.status, v.settings.mots])).toEqual([["retiree", 8], ["en_service", 12]]);
    const v = (await versions())[0]!;
    expect((await admin.action(actions.revenirVersion, { modele: "mots", version: v.id })).reponse).toMatchObject({ donnees: { etat: "revenue", version: 1 } });
    expect((await versions()).map((x) => x.status)).toEqual(["en_service", "retiree"]);
    // La version servie n'a jamais changé de contenu.
    expect((await versions())[0]!.settings).toEqual(depart!.settings);
    expect((await admin.action(actions.revenirVersion, { modele: "quiz", version: (await versions())[1]!.id })).reponse).toEqual({ etat: "ok", donnees: { etat: "change" } });
    expect((await journalDe(v.id))[0]).toMatchObject({ action: "modele_revenu", after: { modele: "mots", version: 1 } });
  });
  it("deux mises en service en même temps laissent une seule version en service", async () => {
    await Promise.all([regler({ mode: "service", mots: 10 }), regler({ mode: "service", mots: 12, voix: false })]);
    expect((await versions()).filter((v) => v.status === "en_service")).toHaveLength(1);
  });
  it("un réglage hors liste est refusé, et la relecture ne règle rien", async () => {
    expect(await regler({ mode: "service", mots: 40 })).toMatchObject({ etat: "invalide" });
    expect((await relecture.action(actions.reglerModele, { ...base, mode: "service" })).reponse).toEqual({ etat: "refuse" });
    expect((await admin.action(actions.reglerModele, { ...base, modele: "quiz", mode: "service" })).reponse).toEqual({ etat: "ok", donnees: { etat: "sansReglage" } });
  });

  it("désactivé, un modèle disparaît pour l'enseignant et pour l'élève ; réactivé, il revient", async () => {
    const jeu = await jeuPret(m, { modele: "paires", titre: `Boussole ${m.marque}` });
    const officiel = await jeuPret(m, { modele: "paires", titre: `Girouette ${m.marque}`, de: null });
    const publie = await contenu(m, { modele: "paires", titre: `Lanterne ${m.marque}`, etat: "publie" });
    const defi = uuidV7();
    await enBase(async (db) => {
      await db.insert(t.assignments).values({ id: defi, classId: m.classeA, createdBy: m.anne, title: "Paires à faire", gameId: jeu, status: "ouvert", opensAt: dans(-0.5), dueAt: dans(3) });
      await db.insert(t.assignmentTargets).values({ assignmentId: defi, classId: m.classeA, studentId: m.ana });
    });
    const prof = { userId: m.anne, nom: "Anne", espace: "enseignant" } as never;
    const ici = new Date();
    const vues = async () => {
      const enseignant = await avecAdulte({ userId: m.anne, espace: "enseignant" }, async (tx) => ({
        defis: (await jeuxPrets(tx, prof, 4)).some((j) => j.id === jeu || j.id === officiel),
        parAdresse: (await jeuxPrets(tx, prof, 4, publie.jeu)).some((j) => j.id === publie.jeu),
        adapte: [jeu, officiel, publie.jeu].includes((await jeuSur(tx, prof, m.notion, 4))?.id ?? ""),
        tableau: (await partieOuverte(tx, jeu, prof)) || (await partieOuverte(tx, defi, prof)),
        accueil: [jeu, publie.jeu].includes((await tableauPropose(tx, prof, [], ici)) ?? ""),
        accueilClasse: (await tableauPropose(tx, prof, [{ id: m.classeA }] as never, ici)) === defi,
        biblio: (await chercherJeux(tx, { mots: "lanterne", annee: "", matiere: "" })).total > 0,
        partage: (await formulairePartage(tx, prof, jeu)).jeux.some((j) => j.id === jeu),
        fiche: await jeuLisible(tx, officiel),
        materiel: (await lireMateriel(tx, prof, [], undefined, ici)).jeux.some((j) => j.id === jeu),
        recherche: (await chercherProf(tx, prof, [], "girouette")).resultats.some((r) => r.cle === `jeu:${officiel}`),
        studio: (await ouvrirStudio(tx, prof, undefined, undefined))!.modeles!.includes("paires"),
      }));
      const eleve = await avecEleve(m.ana, async (tx) => ({
        eleveRecherche: (await chercherMot(tx, { eleveId: m.ana }, "girouette")).resultats.length > 0,
        eleveDefi: (await lireDefi(tx, { eleveId: m.ana }, defi)).jeu !== null,
        eleveIle: !(await lireMonde(tx, { eleveId: m.ana })).reel.fermees!.includes("paires"),
      }));
      return { ...enseignant, ...eleve };
    };
    const partout = await vues();
    expect(Object.entries(partout).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);

    const basculer = async (vers: string) => (await admin.action(actions.basculerModeleJeu, { modele: "paires", vers, motif: "Un défaut à corriger" })).reponse;
    expect(await basculer("desactive")).toMatchObject({ donnees: { etat: "fait" } });
    expect(await basculer("desactive")).toMatchObject({ donnees: { etat: "deja" } });
    try {
      expect(Object.entries(await vues()).filter(([, v]) => v).map(([k]) => k)).toEqual([]);
      const anne = await adulteConnecte(m.courriel("anne"));
      const lignes = JSON.stringify([1, 2, 3, 4].map((n) => ({ mot: `mot${n}`, indice: `indice ${n}` })));
      expect((await anne.action(garderJeu, { modele: "paires", titre: "Essai", matiere: "francais", classe: "", jeu: "", lignes })).reponse).toEqual({ etat: "ok", donnees: { jeu: null, titre: "Essai" } });
      // Un défi déjà donné garde son jeu : ses dates se changent encore.
      const garde = await avecAdulte({ userId: m.anne, espace: "enseignant" }, (tx) => jeuxPrets(tx, prof, 4, jeu, jeu));
      expect(garde.some((j) => j.id === jeu)).toBe(true);
    } finally {
      expect(await basculer("actif")).toMatchObject({ donnees: { etat: "fait" } });
    }
    expect(await vues()).toEqual(partout);
    const [trace] = await enBase((db) => db.select().from(t.auditLog).where(and(eq(t.auditLog.action, "modele_desactive"), eq(t.auditLog.actorId, m.admin))));
    expect(trace).toMatchObject({ reason: "Un défaut à corriger", after: { modele: "paires", etat: "desactive" } });
  });
});

// ---------------------------------------------------------------- AdmTournoi, AdmScores

describe("créer un tournoi", () => {
  const voulu = async (plus: object = {}) => ({ nom: "Tournoi d'essai", annee: "4", jeu: await jeuPret(m, { de: null }), debut: "7 janvier 2030", finale: "31 janvier 2030", recompense: "badge", ...plus });
  const creer = async (plus?: object) => admin.action(actions.creerTournoiPublic, await voulu(plus));

  it("programme un tournoi public d'une année, avec sa finale à 14 h", async () => {
    const nom = `Tournoi ${uuidV7().slice(-8)}`;
    expect((await creer({ nom })).vers).toBe("/admin/tournois");
    const [x] = await enBase((db) => db.select().from(t.tournaments).where(eq(t.tournaments.name, nom)));
    expect(x).toMatchObject({ classId: null, reward: "badge", status: "programme", createdBy: m.admin });
    expect([x!.startsAt, x!.finalAt, x!.endsAt].map((d) => d!.toISOString())).toEqual(["2030-01-07T05:00:00.000Z", "2030-01-31T19:00:00.000Z", "2030-02-01T04:59:00.000Z"]);
    expect(await enBase((db) => db.select({ n: t.leagues.grade }).from(t.leagues).where(eq(t.leagues.tournamentId, x!.id)))).toEqual([{ n: 4 }]);
    expect((await journalDe(x!.id))[0]).toMatchObject({ action: "tournoi_cree" });
  });
  it("une bourse sans avis juridique est refusée par le serveur, puis par la base", async () => {
    const nom = `Bourse ${uuidV7().slice(-8)}`;
    expect((await creer({ nom, recompense: "bourse" })).reponse).toEqual({ etat: "ok", donnees: { etat: "avis" } });
    expect(await enBase((db) => db.select().from(t.tournaments).where(eq(t.tournaments.name, nom)))).toEqual([]);
    const jeu = await jeuPret(m, { de: null });
    const ecrire = equipe("admin", (tx) => tx.insert(t.tournaments).values({ name: nom, gameId: jeu, reward: "bourse", startsAt: dans(1), endsAt: dans(9), createdBy: m.admin }));
    expect(await refusBase(ecrire)).toBe("tournaments_bourse_ck");
  });
  it("refuse une date fausse, un jeu d'enseignant, une autre année, et un modèle retiré", async () => {
    expect((await creer({ debut: "31 février 2030" })).reponse).toEqual({ etat: "invalide", champs: { debut: "date" } });
    expect((await creer({ finale: "2 janvier 2030" })).reponse).toEqual({ etat: "invalide", champs: { finale: "ordre" } });
    expect((await creer({ debut: "1 janvier 2020" })).reponse).toMatchObject({ etat: "invalide", champs: { debut: "passe" } });
    expect((await creer({ jeu: await jeuPret(m) })).reponse).toEqual({ etat: "ok", donnees: { etat: "jeu" } });
    expect((await creer({ annee: "5" })).reponse).toEqual({ etat: "ok", donnees: { etat: "jeu" } });
    const jeu = await jeuPret(m, { de: null, modele: "bingo" });
    await enBase((db) => db.update(t.gameTemplates).set({ status: "desactive" }).where(eq(t.gameTemplates.slug, "bingo")));
    expect((await creer({ jeu })).reponse).toEqual({ etat: "ok", donnees: { etat: "jeu" } });
    expect((await equipe("admin", (tx) => formulaireTournoiPublic(tx))).jeux.some((j) => j.id === jeu)).toBe(false);
    await enBase((db) => db.update(t.gameTemplates).set({ status: "actif" }).where(eq(t.gameTemplates.slug, "bingo")));
  });
});

describe("vérifier un score", () => {
  const trancher = async (v: Visiteur, id: string, decision: string, vu = "a_verifier") => (await v.action(actions.verifierScore, { inscription: id, decision, vu, motif: "Parties regardées une à une" })).reponse;
  const etat = (id: string) => enBase(async (db) => (await db.select({ e: t.tournamentEntries.checkStatus }).from(t.tournamentEntries).where(eq(t.tournamentEntries.id, id)))[0]!.e);

  it("pendant le tournoi, un refus sort du classement et se lève ; le motif est au journal", async () => {
    const { id, tournoi } = await inscription(m);
    expect(await trancher(admin, id, "refuse")).toMatchObject({ donnees: { etat: "fait", apres: "refuse" } });
    expect(await trancher(admin, id, "valide")).toEqual({ etat: "ok", donnees: { etat: "deja" } });
    expect(await trancher(admin, id, "valide", "refuse")).toMatchObject({ donnees: { etat: "fait", apres: "ok" } });
    expect((await journalDe(id)).map((x) => [x.action, x.reason])).toEqual([["score_valide", "Parties regardées une à une"], ["score_refuse", "Parties regardées une à une"]]);
    const s = await equipe("admin", (tx) => lireScores(tx, tournoi));
    expect(JSON.stringify(s)).not.toMatch(/Ana|K\./);
  });
  it("après la fin, un finaliste est validé une seule fois, même à deux", async () => {
    const { id } = await inscription(m, { etat: "termine", check: "ok", finaliste: true });
    const r = await Promise.all([trancher(admin, id, "valide", "ok"), trancher(admin, id, "refuse", "ok")]);
    expect(r.map((x) => (x?.etat === "ok" ? (x.donnees as { etat: string }).etat : "")).sort()).toEqual(["deja", "fait"]);
    const final = await etat(id);
    expect(await trancher(admin, id, "valide", final === "refuse" ? "refuse" : "ok")).toEqual({ etat: "ok", donnees: { etat: "deja" } });
  });
  it("sans motif, ou sans le bon rôle, rien ne change", async () => {
    const { id } = await inscription(m);
    expect((await admin.action(actions.verifierScore, { inscription: id, decision: "valide", vu: "a_verifier", motif: "" })).reponse).toEqual({ etat: "invalide", champs: { motif: "motif" } });
    expect(await trancher(support, id, "refuse")).toEqual({ etat: "refuse" });
    expect(await etat(id)).toBe("a_verifier");
  });
});

// ---------------------------------------------------------------- AdmSupport

describe("support", () => {
  const lire = (id?: string, closes = false) => equipe("support", (tx) => lireSupport(tx, id, closes));
  it("la réponse part par courriel à l'adresse d'aujourd'hui, reste dans la demande, et n'entre pas au journal", async () => {
    const id = await demande(m);
    const avant = courrielsDe(m.courriel("parentana")).length;
    expect((await support.action(actions.repondreSupport, { demande: id, texte: "Votre banque a refusé la carte." })).reponse).toEqual({ etat: "ok", donnees: { etat: "repondu", avant: "nouveau" } });
    const [recu] = courrielsDe(m.courriel("parentana")).slice(avant);
    expect(recu!.texte).toContain("Votre banque a refusé la carte.");
    expect(recu!.sujet).not.toMatch(/paiement|banque/);
    const s = await lire(id);
    expect(s.choisie!.messages.map((x) => [x.equipe, x.texte])).toEqual([[false, "Le paiement ne passe pas."], [true, "Votre banque a refusé la carte."]]);
    expect(s.demandes.find((d) => d.id === id)?.etat).toBe("en_cours");
    const trace = JSON.stringify(await journalDe(id));
    expect(trace).toContain("demande_repondue");
    expect(trace).not.toMatch(/banque|@exemple|Julie/);
  });
  it("sans compte, elle part à l'adresse laissée sur le site", async () => {
    const id = await demande(m, { compte: null });
    await support.action(actions.repondreSupport, { demande: id, texte: "Bonjour, oui." });
    expect(boite.filter((c) => c.a === `ancienne-${id}@exemple.ca`)).toHaveLength(1);
    expect((await lire(id)).choisie!.fiche).toBeNull();
  });
  it("un courriel qui ne part pas se voit sur la demande, sans rien écrire de la personne dans le journal technique", async () => {
    const id = await demande(m);
    const panne = vi.spyOn(courrier, "envoyer").mockRejectedValueOnce(new Error("panne"));
    const technique = vi.spyOn(console, "error").mockImplementation(() => {});
    await support.action(actions.repondreSupport, { demande: id, texte: "Réponse perdue" });
    expect(panne).toHaveBeenCalled();
    expect((await lire(id)).choisie!.note).toContain("n'est pas parti");
    expect(JSON.stringify(technique.mock.calls)).not.toMatch(/@exemple|perdue|Julie/);
  });
  it("une demande close ne reçoit plus de réponse, et se rouvre", async () => {
    const id = await demande(m);
    const changer = async (vers: string) => (await support.action(actions.changerEtatDemande, { demande: id, vers })).reponse;
    expect(await changer("clos")).toMatchObject({ donnees: { etat: "fait" } });
    expect(await changer("clos")).toMatchObject({ donnees: { etat: "deja" } });
    expect((await support.action(actions.repondreSupport, { demande: id, texte: "Trop tard" })).reponse).toEqual({ etat: "ok", donnees: { etat: "close" } });
    expect((await lire(undefined, true)).demandes[0]).toMatchObject({ id, etat: "clos" });
    expect(await changer("en_cours")).toMatchObject({ donnees: { etat: "fait" } });
    expect((await relecture.action(actions.repondreSupport, { demande: id, texte: "Bonjour" })).reponse).toEqual({ etat: "refuse" });
  });
});

// ---------------------------------------------------------------- AdmAnnonces

describe("annonces", () => {
  const publier = async (plus: object) => (await admin.action(actions.publierAnnonce, { message: "Pause d'entretien samedi", publics: ["parents"], commerciale: false, du: "2 janvier 2030", au: "3 janvier 2030", ...plus })).reponse;
  it("jamais d'annonce commerciale pour les élèves : le serveur la refuse, cochée ou non, et la base aussi", async () => {
    const combien = () => enBase(async (db) => (await db.select().from(t.announcements)).length);
    const avant = await combien();
    expect(await publier({ publics: ["eleves"], commerciale: true })).toEqual({ etat: "ok", donnees: { etat: "commerciale" } });
    for (const message of ["Abonnez-vous à Pro", "Rabais de janvier", "Seulement 6,99 $ par mois", "Demande à tes parents d'acheter la suite"]) expect(await publier({ publics: ["parents", "eleves"], message }), message).toEqual({ etat: "ok", donnees: { etat: "commerciale" } });
    expect(await combien()).toBe(avant);
    const ecrire = equipe("admin", (tx) => tx.insert(t.announcements).values({ message: "Rabais", audiences: ["parents", "eleves"], commercial: true, startsAt: dans(1), endsAt: dans(2), createdBy: m.admin }));
    expect(await refusBase(ecrire)).toBe("announcements_eleves_ck");
  });
  it("une annonce ordinaire vise les élèves, une commerciale les adultes ; elle se retire une fois", async () => {
    expect(await publier({ publics: ["eleves"], message: "Architect fait une pause samedi." })).toMatchObject({ donnees: { etat: "programmee" } });
    expect(await publier({ commerciale: true, message: "Rabais de janvier" })).toMatchObject({ donnees: { etat: "programmee" } });
    const id = await annonce(m);
    expect((await equipe("admin", (tx) => lireAnnonces(tx))).annonces!.map((a) => a.id)).toContain(id);
    const retirer = async () => (await admin.action(actions.retirerAnnonceProgrammee, { annonce: id })).reponse;
    expect(await retirer()).toEqual({ etat: "ok", donnees: { etat: "retiree" } });
    expect(await retirer()).toEqual({ etat: "ok", donnees: { etat: "deja" } });
    expect((await equipe("admin", (tx) => lireAnnonces(tx))).annonces!.map((a) => a.id)).not.toContain(id);
  });
  it("sans public, ou finie avant de commencer, elle ne part pas", async () => {
    expect(await publier({ publics: [] })).toMatchObject({ etat: "invalide", champs: { publics: expect.any(String) as string } });
    expect(await publier({ au: "1 janvier 2030" })).toEqual({ etat: "invalide", champs: { au: "ordre" } });
  });
});
