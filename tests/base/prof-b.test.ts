import { and, eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { chercherBiblio, chercherPartout, donnerLecon, ecrireAClasse, ecrireAuParent, exporterJeu, garderCase, garderJeu, lireFiche, lireFilParent, modifierAvis, modifierLecon, modifierProfil, partagerJeu, quitterPartout, supprimerCase } from "@/server/actions/prof-b";
import type { QuiAdulte } from "@/server/acces/cadre";
import { avecAdulte, t, uuidV7 } from "@/server/db";
import { GET as fichier } from "@/app/enseignant/exporter/[id]/fichier/route";
import PageExport from "@/app/enseignant/exporter/[id]/page";
import type { Fabriques } from "@/server/exports/fabrique";
import { ouvrirArchive } from "@/server/fichiers/archive";
import { mesClasses } from "@/server/prof-a/commun";
import { chargerTableau } from "@/server/prof-a/tableau";
import { bibliotheque, formulairePartage, signature } from "@/server/prof-b/biblio";
import { lireCompte } from "@/server/prof-b/compte";
import { exporter, exportPret, tableauBilan, telecharger } from "@/server/prof-b/exports";
import { lireFicheJeu } from "@/server/prof-b/fiches";
import { lireOffre, periodeAbonnement } from "@/server/prof-b/offre";
import { lirePlan } from "@/server/prof-b/plan";
import { lireMessagerie } from "@/server/prof-b/messagerie";
import { lireRessource } from "@/server/prof-b/ressource";
import { ouvrirStudio } from "@/server/prof-b/studio";
import { confirmerCourriel, demanderCourriel } from "@/server/actions/cpt";
import { modifierCompte } from "@/server/actions/fam";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte } from "./sessions";
import { courrielsDe, jetonDe, proprietes, Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let anne: Visiteur;
let bruno: Visiteur;
const comme = <T>(qui: "anne" | "bruno", faire: Parameters<typeof avecAdulte<T>>[1]) => avecAdulte({ userId: m[qui], espace: "enseignant" }, faire);
const q = (qui: "anne" | "bruno") => ({ userId: m[qui], nom: `${qui} Tremblay`, courriel: m.courriel(qui), roles: [], espaces: ["enseignant"], espace: "enseignant", sessionId: uuidV7() }) as unknown as QuiAdulte;
const donnees = (r: { reponse: { etat: string; donnees?: unknown } | null }) => (r.reponse?.etat === "ok" ? r.reponse.donnees : r.reponse) as never;
const LIGNES = ["maçon", "peintre", "plombier", "menuisier", "soudeur"].map((mot, i) => ({ mot, indice: `Indice ${i}` }));
const voulu = (plus: object = {}) => ({ modele: "paires", titre: `Métiers ${m.marque}`, matiere: "francais", classe: "", jeu: "", lignes: JSON.stringify(LIGNES), ...plus });
const creer = async (plus: object = {}, v = anne) => (donnees(await v.action(garderJeu, voulu(plus))) as { jeu: string }).jeu;
const partage = (jeu: string, plus: object = {}) => ({ jeu, but: "Réviser les métiers.", droit: "oui", sansEleve: "oui", signature: "nom", ...plus });
const versions = (jeu: string) => p.db.select().from(t.gameVersions).where(eq(t.gameVersions.gameId, jeu));
const trouver = async (mots: string, v = bruno) => donnees(await v.action(chercherBiblio, { mots, annee: "", matiere: "", depuis: 0 })) as { jeux: { id: string; auteur: string }[]; total: number };

beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  await p.db.update(t.users).set({ spaces: ["enseignant"], name: "Bruno Côté" }).where(eq(t.users.id, m.bruno));
  await p.db.update(t.users).set({ name: "Anne Tremblay" }).where(eq(t.users.id, m.anne));
  anne = await adulteConnecte(m.courriel("anne"));
  bruno = await adulteConnecte(m.courriel("bruno"));
});
afterAll(() => p.fermer());

describe("studio", () => {
  it("crée un jeu prêt, à soi, et le rouvre pareil", async () => {
    const jeu = await creer({ classe: "" });
    expect((await p.db.select().from(t.games).where(eq(t.games.id, jeu)))[0]).toMatchObject({ ownerId: m.anne, origin: "manuel", status: "pret", templateSlug: "paires" });
    const vue = await comme("anne", (tx) => ouvrirStudio(tx, q("anne"), undefined, jeu));
    expect(vue).toMatchObject({ jeu, modele: "paires", lignes: LIGNES });
    expect(await comme("bruno", (tx) => ouvrirStudio(tx, q("bruno"), undefined, jeu))).toBeNull();
  });
  it("garde telles quelles les réponses qui ressemblent à des nombres ou à du code", async () => {
    const lignes = ["10", "007", "1.50", "true", "null"].map((indice, i) => ({ mot: `Calcul ${i}`, indice }));
    const jeu = await creer({ lignes: JSON.stringify(lignes) });
    expect((await comme("anne", (tx) => ouvrirStudio(tx, q("anne"), undefined, jeu)))!.lignes).toEqual(lignes);
    expect((await comme("anne", (tx) => lireFicheJeu(tx, jeu)))!.lignes.map((l) => l.reponse)).toEqual(lignes.map((l) => l.indice));
    expect((await comme("anne", (tx) => chargerTableau(tx, q("anne"), jeu)))!.questions.map((x) => x.reponse)).toEqual(lignes.map((l) => l.indice));
  });
  it("mène au défi si une classe est choisie ; la classe d'un autre est ignorée", async () => {
    expect((await anne.action(garderJeu, voulu({ classe: m.classeA }))).vers).toMatch(new RegExp(`defis/nouveau\\?jeu=.+&classe=${m.classeA}`));
    expect((await anne.action(garderJeu, voulu({ classe: m.classeB }))).vers).toBeNull();
  });
  it("refait les contrôles de l'écran", async () => {
    for (const plus of [{ lignes: "[]" }, { lignes: "{" }, { titre: " " }, { titre: "<b>x</b>" }, { lignes: JSON.stringify([...LIGNES, { mot: "maçon", indice: "encore" }]) }, { modele: "enquete" }]) expect((await anne.action(garderJeu, voulu(plus))).reponse, JSON.stringify(plus)).toMatchObject({ etat: "invalide" });
  });
  it("un jeu modifié reçoit une version de plus ; le jeu d'un autre n'est jamais touché", async () => {
    const jeu = await creer();
    expect(await creer({ jeu, titre: "Bis" })).toBe(jeu);
    expect(await versions(jeu)).toHaveLength(2);
    expect(await creer({ jeu }, bruno)).not.toBe(jeu);
    expect(await versions(jeu)).toHaveLength(2);
  });
});

describe("bibliothèque", () => {
  it("un partage part en relecture, sans être visible, et n'apparaît qu'une fois publié", async () => {
    const jeu = await creer({ titre: `Forêt ${m.marque}` });
    expect((await anne.action(partagerJeu, partage(jeu, { signature: "anonyme" }))).vers).toContain("partage=ok");
    const l = async () => (await p.db.select().from(t.libraryItems).where(eq(t.libraryItems.gameId, jeu)))[0]!;
    expect(await l()).toMatchObject({ status: "en_attente", authorLabel: "Anonyme", publishedAt: null });
    expect((await trouver(`foret ${m.marque}`)).total).toBe(0);
    expect(donnees(await bruno.action(lireFiche, { jeu }))).toMatchObject({ etat: "refuse" });
    expect(donnees(await anne.action(partagerJeu, partage(jeu)))).toEqual({ etat: "deja" });

    await p.db.update(t.libraryItems).set({ status: "publie", publishedAt: new Date() }).where(eq(t.libraryItems.gameId, jeu));
    const r = await trouver(`foret ${m.marque}`);
    expect(r.jeux.map((j) => j.id)).toEqual([jeu]);
    // L'anonymat tient dans tout ce qui part au navigateur.
    const envoye = JSON.stringify([r, donnees(await bruno.action(lireFiche, { jeu })), donnees(await bruno.action(chercherPartout, { mots: `foret ${m.marque}` })), await comme("bruno", async (tx) => bibliotheque(tx, q("bruno"), await mesClasses(tx, q("bruno")), false))]);
    expect(envoye).not.toMatch(new RegExp(`Tremblay|${m.anne}|${m.courriel("anne")}`));

    // Rouvrir un jeu publié crée un autre jeu : le contenu relu ne bouge pas.
    const copie = await creer({ jeu, titre: "Changé" });
    expect(copie).not.toBe(jeu);
    expect(await versions(jeu)).toHaveLength(1);
  });
  it("jamais publié directement : la base le refuse aussi", async () => {
    const jeu = await creer();
    await expect(comme("anne", (tx) => tx.insert(t.libraryItems).values({ gameId: jeu, sharedBy: m.anne, authorLabel: "x", subjectLabel: "x", purpose: "x", status: "publie" }))).rejects.toThrow();
  });
  it("les deux cases et le but sont obligatoires", async () => {
    const jeu = await creer();
    for (const plus of [{ droit: "" }, { sansEleve: "" }, { but: " " }]) expect((await anne.action(partagerJeu, partage(jeu, plus))).reponse).toMatchObject({ etat: "invalide" });
    expect((await bruno.action(partagerJeu, partage(jeu))).reponse).toMatchObject({ etat: "refuse" });
  });
  it("une correction demandée se renvoie, avec la remarque", async () => {
    const jeu = await creer();
    await anne.action(partagerJeu, partage(jeu));
    const [l] = await p.db.update(t.libraryItems).set({ status: "correction" }).where(eq(t.libraryItems.gameId, jeu)).returning();
    await p.db.insert(t.reviews).values({ libraryItemId: l!.id, reviewerId: m.relecture, decision: "correction", checklist: {}, comment: "Précisez l'indice 2." });
    expect((await comme("anne", (tx) => formulairePartage(tx, q("anne"), jeu))).jeux.find((j) => j.id === jeu)).toMatchObject({ remarque: "Précisez l'indice 2." });
    // La correction garde le même jeu, puis repart.
    expect(await creer({ jeu })).toBe(jeu);
    expect((await anne.action(partagerJeu, partage(jeu))).vers).toContain("partage=ok");
  });
  it("signe « Anne T. », jamais le nom entier", () => {
    expect([signature("Anne Tremblay"), signature("Madonna"), signature("Marie-Ève de la Côte")]).toEqual(["Anne T.", "Madonna", "Marie-Ève C."]);
  });
});

describe("exports", () => {
  const options = { corrige: true, gros: false, niveaux: false };
  const fausse: Fabriques = { docx: async () => ({ contenu: new TextEncoder().encode("fichier"), pages: 3 }) };
  const compte = async (qui: "anne" | "bruno" = "anne") => (await p.db.select().from(t.usageCounters).where(and(eq(t.usageCounters.userId, m[qui]), eq(t.usageCounters.counter, "export"))))[0]?.used ?? 0;
  const lignesDe = (jeu: string) => p.db.select().from(t.exports_).where(eq(t.exports_.gameId, jeu));
  const oublier = () => p.db.delete(t.usageCounters).where(eq(t.usageCounters.counter, "export"));
  const demander = (jeu: string, plus: Partial<{ format: "docx" | "pptx" | "pdf"; options: typeof options }> = {}, f?: Fabriques) => comme("anne", (tx) => exporter(tx, q("anne"), { jeu, format: "docx", options, ...plus }, f));
  const idDe = (vers: string | null) => /exporter\/([\w-]{36})\/pret/.exec(vers ?? "")?.[1] ?? "";
  beforeEach(oublier);

  it("Google Docs et Canva le disent et ne comptent rien", async () => {
    const jeu = await creer();
    for (const format of ["google_docs", "canva"]) expect(donnees(await anne.action(exporterJeu, { jeu, format }))).toEqual({ etat: "pas_offert" });
    expect(await compte()).toBe(0);
    expect(await lignesDe(jeu)).toHaveLength(0);
  });
  it("par l'écran, dans les trois formats : le fichier s'ouvre, appartient à une personne, et l'export est au journal", async () => {
    const jeu = await creer({ titre: "Les métiers d'été !" });
    for (const [format, debut] of [["docx", "PK"], ["pptx", "PK"], ["pdf", "%PDF-"]] as const) {
      const id = idDe((await anne.action(exporterJeu, { jeu, format, corrige: "oui", gros: "non", ...(format === "docx" ? { niveaux: "non" } : {}) })).vers);
      // Une case vide du formulaire envoie « non » : elle ne compte pas comme cochée.
      expect((await p.db.select().from(t.exports_).where(eq(t.exports_.id, id)))[0]!.options).toEqual({ corrige: true, gros: false, niveaux: false });
      const r = await anne.route(fichier, { params: { id } });
      expect([r.status, r.headers.get("content-disposition"), r.headers.get("cache-control")]).toEqual([200, `attachment; filename="les-metiers-d-ete.${format}"`, "private, no-store"]);
      const octets = Buffer.from(await r.arrayBuffer());
      expect(octets.toString("latin1").startsWith(debut)).toBe(true);
      if (format === "docx") expect(ouvrirArchive(octets, 5_000_000)("word/document.xml")).toContain("maçon");
      // Le même lien, dans une autre session : rien. Pas même son existence.
      expect((await bruno.route(fichier, { params: { id } })).status).toBe(404);
      expect((await new Visiteur().route(fichier, { params: { id } })).status).toBe(401);
      expect(await comme("bruno", (tx) => exportPret(tx, id))).toBeNull();
    }
    expect(await compte()).toBe(3);
    const trace = await p.db.select().from(t.auditLog).where(and(eq(t.auditLog.action, "jeu.export"), eq(t.auditLog.targetId, jeu)));
    expect(trace.map((x) => x.after)).toEqual([{ format: "docx" }, { format: "pptx" }, { format: "pdf" }]);
    expect(JSON.stringify(trace)).not.toContain("métiers");
  });
  it("une fabrication ratée ne compte rien", async () => {
    const jeu = await creer();
    const muet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await demander(jeu, {}, { docx: () => Promise.reject(new Error(`Métiers ${m.marque}`)) })).toEqual({ etat: "echec" });
    expect(JSON.stringify(muet.mock.calls)).not.toContain(m.marque);
    muet.mockRestore();
    // Un signe que le PDF ne sait pas dessiner : le dire, ne rien compter, et Word reste possible.
    const rare = await creer({ titre: "Écriture inuktitut ᐃᓄᒃᑎᑐᑦ" });
    expect(await demander(rare, { format: "pdf" })).toEqual({ etat: "signes" });
    expect([await compte(), (await lignesDe(jeu)).length, (await lignesDe(rare)).length]).toEqual([0, 0, 0]);
    expect((await demander(rare)).etat).toBe("pret");
  });
  it("une panne après le quota rend tout : ni compte, ni ligne", async () => {
    const jeu = await creer();
    await expect(comme("anne", async (tx) => {
      expect((await exporter(tx, q("anne"), { jeu, format: "docx", options })).etat).toBe("pret");
      throw new Error("coupure");
    })).rejects.toThrow("coupure");
    expect([await compte(), (await lignesDe(jeu)).length]).toEqual([0, 0]);
  });
  it("huit clics en même temps sur le même export : un seul fichier, un seul compte", async () => {
    const jeu = await creer();
    const r = await Promise.all(Array.from({ length: 8 }, () => anne.action(exporterJeu, { jeu, format: "docx", corrige: "oui" })));
    expect(new Set(r.map((x) => idDe(x.vers))).size).toBe(1);
    expect([await compte(), (await lignesDe(jeu)).length]).toEqual([1, 1]);
    // D'autres options, ou un jeu modifié depuis : c'est un autre fichier.
    await demander(jeu, { options: { ...options, gros: true } });
    expect(await compte()).toBe(2);
    await creer({ jeu, titre: "Changé" });
    await demander(jeu);
    expect(await compte()).toBe(3);
  });
  it("huit exports différents en même temps : cinq passent, puis l'écran de la limite, et les fichiers déjà faits restent", async () => {
    const jeux = await Promise.all(Array.from({ length: 8 }, () => creer()));
    const r = await Promise.all(jeux.map((jeu) => demander(jeu, {}, fausse)));
    expect(r.filter((x) => x.etat === "pret")).toHaveLength(5);
    expect(r.filter((x) => x.etat === "limite")).toHaveLength(3);
    expect(await compte()).toBe(5);
    const refuse = jeux[r.findIndex((x) => x.etat === "limite")]!;
    expect((await anne.action(exporterJeu, { jeu: refuse, format: "pdf" })).vers).toBe(`/enseignant/exporter/${refuse}`);
    // Refaire le même ne coûte rien, même à la limite.
    const [fait, ligne] = [jeux[r.findIndex((x) => x.etat === "pret")]!, r.find((x) => x.etat === "pret")];
    expect(await demander(fait, {}, fausse)).toEqual(ligne);
    expect(await compte()).toBe(5);
    const page = async (recherche: Record<string, string>) => {
      const { contenu } = proprietes((await anne.page(PageExport, { id: refuse }, recherche)).rendu) as { contenu: () => Promise<ReactNode> };
      return JSON.stringify(proprietes(await anne.lire(contenu)));
    };
    expect(await page({})).toContain("papier=1");
    expect(await page({ papier: "1" })).not.toContain("papier=1");
  });
  it("le lien rend toujours le jeu exporté, expire, et s'éteint avec le jeu", async () => {
    const jeu = await creer({ titre: "Avant" });
    const { id } = (await demander(jeu, { format: "docx" })) as { id: string };
    const lire = async () => ouvrirArchive(Buffer.from(await (await comme("anne", (tx) => telecharger(tx, id))).arrayBuffer()), 5_000_000)("word/document.xml");
    const avant = await lire();
    await creer({ jeu, titre: "Avant", lignes: JSON.stringify(LIGNES.map((l) => ({ ...l, indice: `Changé ${l.indice}` }))) });
    expect(await lire()).toBe(avant);
    const etat = async () => [(await comme("anne", (tx) => exportPret(tx, id)))?.adresse ?? null, (await comme("anne", (tx) => telecharger(tx, id))).status];
    expect(await etat()).toEqual([`/enseignant/exporter/${id}/fichier`, 200]);
    await p.db.update(t.games).set({ deletedAt: new Date() }).where(eq(t.games.id, jeu));
    expect(await etat()).toEqual([null, 404]);
    await p.db.update(t.games).set({ deletedAt: null }).where(eq(t.games.id, jeu));
    await p.db.update(t.exports_).set({ expiresAt: dans(-1) }).where(eq(t.exports_.id, id));
    expect(await etat()).toEqual([null, 404]);
  });
  it("un prénom de la classe dans le titre ne va pas dans le nom du fichier", async () => {
    const [eleve] = await p.db.select().from(t.students).where(eq(t.students.id, m.ana));
    const jeu = await creer({ titre: `Dictée de ${eleve!.firstName}` });
    await demander(jeu);
    expect((await lignesDe(jeu))[0]!.fileName).toBe("fiche.docx");
  });
  it("ne promet pas une version simple que le jeu n'a pas", async () => {
    const jeu = await creer({ modele: "cartes" });
    const tout = { corrige: true, gros: true, niveaux: true };
    for (const [format, cas] of [["docx", "corrige"], ["pptx", "corrige"]] as const) {
      const { id } = (await demander(jeu, { format, options: tout })) as { id: string };
      expect(await comme("anne", (tx) => exportPret(tx, id))).toMatchObject({ cas, format });
    }
  });
  it("le bilan d'un élève sans partage reste vide, sans la note privée", async () => {
    const b = await comme("anne", async (tx) => tableauBilan(tx, q("anne"), m.cleo, await mesClasses(tx, q("anne"))));
    expect(b).toMatchObject({ lignes: [], notes: ["Le parent ne partage pas les progrès de cet élève. Le bilan reste vide."] });
    expect(await comme("bruno", async (tx) => tableauBilan(tx, q("bruno"), m.ana, await mesClasses(tx, q("bruno"))))).toBeNull();
  });
});

describe("offre", () => {
  it("un mois commence le jour de l'abonnement, même un 31", () => {
    expect(periodeAbonnement("2026-12-29", "2026-12-29")).toEqual({ periode: "2026-12-29", repart: "2027-01-29" });
    expect(periodeAbonnement("2026-01-31", "2026-03-01")).toEqual({ periode: "2026-02-28", repart: "2026-03-31" });
    expect(periodeAbonnement("2026-06-10", "2027-01-09")).toEqual({ periode: "2026-12-10", repart: "2027-01-10" });
  });
  it("gratuite par défaut, licence d'école ensuite", async () => {
    const lire = () => comme("bruno", (tx) => lireOffre(tx, q("bruno"), new Date()));
    expect(await lire()).toMatchObject({ genre: "gratuite", exports: { max: 5 } });
  });
});

describe("planification", () => {
  it("ajoute, change de jour, garde l'heure, retire ; douze éléments au plus", async () => {
    const lundi = "2027-01-11";
    const base = { classe: m.classeA, titre: "Dictée", genre: "hors", jour: lundi };
    expect(donnees(await anne.action(garderCase, base))).toEqual({ etat: "enregistre" });
    const lire = () => comme("anne", async (tx) => lirePlan(tx, await mesClasses(tx, q("anne")), (await mesClasses(tx, q("anne")))[0], lundi, new Date()));
    const une = (await lire()).jours[0]!.cases[0]!;
    expect(une).toMatchObject({ titre: "Dictée", genre: "hors", detail: "Hors plateforme" });
    await p.db.update(t.planItems).set({ detail: "À rendre 16 h" }).where(eq(t.planItems.id, une.id));
    await anne.action(garderCase, { ...base, case: une.id, titre: "Bilan", genre: "rendre", jour: "2027-01-15" });
    const v = await lire();
    expect(v.jours[0]!.cases).toEqual([]);
    expect(v.jours[4]).toMatchObject({ nom: "Vendredi 15", cases: [{ titre: "Bilan", detail: "À rendre 16 h" }] });
    // Avec la classe de Bruno dans la demande, rien ne bouge chez Anne.
    expect((await bruno.action(supprimerCase, { classe: m.classeB, case: une.id })).reponse).toMatchObject({ etat: "ok" });
    expect((await lire()).jours[4]!.cases).toHaveLength(1);
    await anne.action(supprimerCase, { classe: m.classeA, case: une.id });
    expect((await lire()).jours[4]!.cases).toEqual([]);
    const r = await Promise.all(Array.from({ length: 14 }, () => anne.action(garderCase, base)));
    expect(r.filter((x) => (donnees(x) as { etat: string }).etat === "plein")).toHaveLength(2);
    expect((await anne.action(garderCase, { ...base, jour: "2035-01-01" })).reponse).toMatchObject({ etat: "invalide" });
  });
});

describe("recherche", () => {
  it("trouve sans accents et par synonyme, seulement ce qu'on a le droit de voir", async () => {
    await creer({ titre: `Soustraction ${m.marque}`, matiere: "mathematique" });
    const titres = async (v: Visiteur, mots: string) => (donnees(await v.action(chercherPartout, { mots })) as { resultats: { titre: string; href: string }[] }).resultats;
    expect((await titres(anne, `moins ${m.marque}`)).map((r) => r.titre)).toEqual([`Soustraction ${m.marque}`]);
    expect(await titres(bruno, `moins ${m.marque}`)).toEqual([]);
    const cleo = await titres(anne, "cleo");
    expect(cleo).toHaveLength(1);
    expect(cleo[0]!.href).not.toMatch(/cl[ée]o/i);
    expect((await titres(bruno, "cleo")).filter((r) => r.href.includes("/eleves/"))).toEqual([]);
  });
});

describe("fiches de leçon", () => {
  it("se modifie sur place ; donnée à une autre classe, elle est copiée une seule fois", async () => {
    const lecon = uuidV7();
    await p.db.insert(t.lessons).values({ id: lecon, ownerId: m.anne, classId: m.classeA, title: "L'arbre", subject: "sciences", grade: 4, pages: [["Un.", "Deux."], ["Trois."]] });
    expect((await anne.action(modifierLecon, { lecon, quoi: "phrase", page: 0, rang: 1, texte: "Deux, corrigé." })).reponse).toMatchObject({ etat: "ok" });
    const vue = (await comme("anne", async (tx) => lireRessource(tx, q("anne"), lecon, await mesClasses(tx, q("anne")))))!;
    expect(JSON.stringify(vue.pages)).toContain("Deux, corrigé.");
    expect(donnees(await anne.action(donnerLecon, { lecon, classe: m.classeA }))).toEqual({ classe: "4e A" });
    expect((await p.db.select().from(t.lessons).where(eq(t.lessons.id, lecon)))[0]).toMatchObject({ status: "visible" });
    await p.db.insert(t.classTeachers).values({ classId: m.classeB, userId: m.anne });
    await anne.action(donnerLecon, { lecon, classe: m.classeB });
    await anne.action(donnerLecon, { lecon, classe: m.classeB });
    expect(await p.db.select().from(t.lessons).where(and(eq(t.lessons.classId, m.classeB), eq(t.lessons.title, "L'arbre")))).toHaveLength(1);
    await p.db.delete(t.classTeachers).where(and(eq(t.classTeachers.classId, m.classeB), eq(t.classTeachers.userId, m.anne)));
  });
});

describe("messages", () => {
  const vue = (qui: "anne" | "bruno", voulu: { avec?: string; eleve?: string } = {}) => comme(qui, async (tx) => lireMessagerie(tx, q(qui), await mesClasses(tx, q(qui)), voulu, new Date()));
  const auParent = (plus: object = {}) => ({ eleve: m.ana, classe: m.classeA, parent: m.parentAna, texte: "Bonjour,\nAna progresse.", ...plus });
  it("de la fiche à la conversation, sans mêler les familles ni les enseignants", async () => {
    const v = await vue("anne", { eleve: m.ana });
    expect(v.ouverte).toMatchObject({ detail: "Parent d'Ana K.", active: true, messages: [], prive: { parent: m.parentAna } });
    expect(donnees(await anne.action(ecrireAuParent, auParent()))).toEqual({ etat: "envoye" });
    // Le courriel ne dit ni qui, ni quoi.
    const avis = courrielsDe(m.courriel("parentana"));
    expect(avis).toHaveLength(1);
    expect(JSON.stringify(avis)).not.toMatch(/progresse|\bAna\b|Tremblay/);
    expect(donnees(await anne.action(ecrireAuParent, auParent({ parent: m.parentBen })))).toEqual({ etat: "impossible" });
    expect((await anne.action(ecrireAuParent, auParent({ texte: " \u0000 " }))).reponse).toMatchObject({ etat: "invalide" });
    expect(JSON.stringify(await vue("bruno"))).not.toContain("progresse");
    expect(await vue("anne", { eleve: m.cleo })).toMatchObject({ ouverte: null, reel: { sansParent: true } });
  });
  it("un nouveau message se marque lu une fois ouvert", async () => {
    const fil = (await vue("anne", { eleve: m.ana })).ouverte!.prive!.fil!;
    await p.db.insert(t.messages).values({ threadId: fil, senderId: m.parentAna, body: "Merci !" });
    expect((await vue("anne")).ouverte).toMatchObject({ nouveau: true });
    await anne.action(lireFilParent, { fil });
    expect((await vue("anne")).ouverte).toMatchObject({ nouveau: false });
  });
  it("un mot à la classe n'arrive qu'aux parents de cette classe, avec un seul courriel par jour", async () => {
    const avant = courrielsDe(m.courriel("parentana")).length;
    for (const texte of ["Sortie jeudi.", "Apportez un manteau."]) expect(donnees(await anne.action(ecrireAClasse, { classe: m.classeA, texte }))).toEqual({ etat: "envoye" });
    expect(courrielsDe(m.courriel("parentana"))).toHaveLength(avant + 1);
    const lus = (id: string) => avecAdulte({ userId: id, espace: "famille" }, (tx) => tx.select({ x: t.messages.body }).from(t.messages).innerJoin(t.threads, and(eq(t.threads.id, t.messages.threadId), eq(t.threads.kind, "classe"))));
    expect(await lus(m.parentAna)).toHaveLength(2);
    expect(await lus(m.parentBen)).toHaveLength(0);
    expect((await vue("anne", { avec: "c1" })).ouverte).toMatchObject({ nom: "Tous les parents de 4e A", classe: m.classeA, messages: [{ texte: "Sortie jeudi." }, { texte: "Apportez un manteau." }] });
  });
});

describe("compte", () => {
  const lire = async (id: string) => (await p.db.select().from(t.users).where(eq(t.users.id, id)))[0]!;
  const recu = (a: string) => jetonDe(courrielsDe(a).at(-1));
  it("un avis se coupe sans toucher aux autres", async () => {
    await anne.action(modifierAvis, { avis: "message", actif: false });
    await anne.action(modifierAvis, { avis: "resume_lundi", actif: true });
    expect((await comme("anne", (tx) => lireCompte(tx, q("anne"), new Date()))).avis).toEqual({ message: false, jeu_ia: true, resume_lundi: true });
  });
  it("l'adresse change seulement par le lien, dans le bon compte, une seule fois", async () => {
    const nouvelle = `neuve.${m.marque}@exemple.ca`;
    const profil = { nom: "Mme Anne", courriel: nouvelle, langue: "fr-CA" };
    expect((await anne.action(modifierProfil, { ...profil, courriel: "pas-une-adresse" })).reponse).toMatchObject({ donnees: { etat: "refus", raison: "invalide" } });
    expect(donnees(await anne.action(modifierProfil, profil))).toEqual({ etat: "confirmer", adresse: nouvelle });
    expect(await lire(m.anne)).toMatchObject({ email: m.courriel("anne"), displayName: "Mme Anne" });
    const jeton = recu(nouvelle);
    expect(jeton).toHaveLength(43);
    expect(donnees(await bruno.action(confirmerCourriel, { jeton, espace: "enseignant" }))).toEqual({ etat: "mort" });
    expect(donnees(await anne.action(confirmerCourriel, { jeton, espace: "enseignant" }))).toEqual({ etat: "fait", adresse: nouvelle });
    expect(await lire(m.anne)).toMatchObject({ email: nouvelle, emailVerified: true });
    expect(JSON.stringify(courrielsDe(m.courriel("anne")).at(-1))).toContain("vient de changer");
    expect(donnees(await anne.action(confirmerCourriel, { jeton, espace: "enseignant" }))).toEqual({ etat: "mort" });
    const journal = JSON.stringify(await p.db.select().from(t.auditLog).where(eq(t.auditLog.actorId, m.anne)));
    expect(journal).toContain("compte.courriel_change");
    expect(journal).not.toContain("@");
  });
  it("un parent et une direction passent par le même parcours, et le lien mène à leur espace", async () => {
    for (const [qui, espace, id] of [["parentana", "famille", m.parentAna], ["direction", "ecole", m.direction]] as const) {
      const v = await adulteConnecte(m.courriel(qui), espace);
      const autre = await adulteConnecte(m.courriel(qui), espace);
      const nouvelle = `neuf-${espace}.${m.marque}@exemple.ca`;
      const demander = (courriel: string) => (espace === "famille" ? v.action(modifierCompte, { nom: "Nadia Essai", courriel, langue: "fr-CA" }) : v.action(demanderCourriel, { courriel, espace }));
      expect(donnees(await demander("a@yopmail.com"))).toEqual({ etat: "refus", raison: "temporaire" });
      expect(donnees(await demander(nouvelle))).toEqual({ etat: "confirmer", adresse: nouvelle });
      expect((await lire(id)).email).toBe(m.courriel(qui));
      expect(courrielsDe(nouvelle).at(-1)!.texte).toContain(`/${espace}/compte/courriel#jeton=`);
      const jeton = recu(nouvelle);
      // Volé par une autre personne connectée, ou présenté sous un espace qui n'est pas à soi : rien.
      expect(donnees(await bruno.action(confirmerCourriel, { jeton, espace: "enseignant" }))).toEqual({ etat: "mort" });
      expect((await bruno.action(confirmerCourriel, { jeton, espace })).reponse).toEqual({ etat: "refuse" });
      const deux = await Promise.all([1, 2].map(() => v.action(confirmerCourriel, { jeton, espace })));
      expect(deux.map((r) => (donnees(r) as { etat: string }).etat).sort()).toEqual(["fait", "mort"]);
      expect((await lire(id)).email).toBe(nouvelle);
      expect(JSON.stringify(courrielsDe(m.courriel(qui)).at(-1))).toContain("vient de changer");
      // L'autre appareil est fermé, celui-ci reste.
      expect((await autre.action(demanderCourriel, { courriel: nouvelle, espace })).reponse).toEqual({ etat: "session" });
      expect(donnees(await v.action(demanderCourriel, { courriel: nouvelle, espace }))).toEqual({ etat: "pareil" });
    }
  });
  it("une adresse déjà prise ne se devine pas avant l'ouverture du lien", async () => {
    const prise = m.courriel("parentben");
    expect(donnees(await bruno.action(modifierProfil, { nom: "M. Bruno", courriel: prise, langue: "fr-CA" }))).toEqual({ etat: "confirmer", adresse: prise });
    expect(donnees(await bruno.action(confirmerCourriel, { jeton: recu(prise), espace: "enseignant" }))).toEqual({ etat: "prise" });
    expect((await lire(m.bruno)).email).toBe(m.courriel("bruno"));
  });
  it("« Me déconnecter partout » ferme aussi cet appareil", async () => {
    expect((await bruno.action(quitterPartout, {})).vers).toBe("/");
    expect(await p.db.select().from(t.sessions).where(eq(t.sessions.userId, m.bruno))).toHaveLength(0);
  });
});
