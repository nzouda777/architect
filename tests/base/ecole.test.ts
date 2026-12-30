import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as lireFichier } from "@/app/ecole/classes/import/route";
import { GET as registre } from "@/app/ecole/renseignements/registre/route";
import type { QuiAdulte } from "@/server/acces/cadre";
import { annulerImport, changerMembre, confirmerImport, corrigerLigne, inviterEquipe, modifierEcole, recevoirFacture, relancerAccords, relancerInvitation, remettreMembre, retirerMembre } from "@/server/actions/ecole";
import { avecAdulte, t, uuidV7, type Tx } from "@/server/db";
import { lireImport } from "@/server/ecole/importer";
import { lireAccueilEcole, lireEquipe, lireMembre, lireRapportEcole, lireVie } from "@/server/ecole/lectures";
import { lireFacture, lireLicence } from "@/server/ecole/licences";
import { maintenant } from "@/server/horloge";
import { decalerJour, lundiDe } from "@/server/temps-de-jeu";
import { codeActuel } from "@/server/prof-a/classes";
import { ecrireXlsx } from "@/server/fichiers/tableur";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte } from "./sessions";
import { courrielsDe, type Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let v: Visiteur;
let autre: Visiteur;
const reponse = (r: { reponse: unknown }) => r.reponse as { etat: string; donnees?: Record<string, unknown> };
const qui = (userId: string) => ({ userId, nom: "Direction", espace: "ecole" }) as unknown as QuiAdulte;
const lire = <T>(faire: (tx: Tx, q: QuiAdulte) => Promise<T>, userId = m.direction) => avecAdulte({ userId, espace: "ecole" }, (tx) => faire(tx, qui(userId)));
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  v = await adulteConnecte(m.courriel("direction"), "ecole");
  autre = await adulteConnecte(m.courriel("autredirection"), "ecole");
});
afterAll(() => p.fermer());

const LIGNES = [["Prénom", "Nom de famille", "Classe", "Enseignant", "Code permanent"], ["Lia", "Morin", "4e A", "anne", "MORL01019901"], ["Emma", "Petit", "5e C", "bruno", ""], ["Emma", "Perron", "5e C", "bruno", ""], ["Noé", "Roy", "4A", "", ""], ["Théo", "Lavoie", "5e C", "Inconnue", ""], ["Ana", "Keïta", "4e A", "anne", ""]];
const envoyer = async (qui: Visiteur, lignes: string[][] = LIGNES) => {
  const contenu = ecrireXlsx([{ nom: "Liste", lignes }]).toString("base64");
  const r = await qui.route(lireFichier, { methode: "POST", corps: { nom: "liste.xlsx", contenu } });
  return (await r.json()) as { etat: string; id: string; raison?: string };
};
const eleves = async () => (await p.db.select({ id: t.students.id }).from(t.students).where(eq(t.students.schoolId, m.ecole))).length;

describe("import de l'école", () => {
  let id: string;
  it("lit et montre, sans rien créer ni garder de trop", async () => {
    const avant = await eleves();
    const r = await envoyer(v);
    expect(r.etat).toBe("lu");
    id = r.id;
    expect(await eleves()).toBe(avant);
    const d = await lire((tx, q) => lireImport(tx, q, id));
    expect([d.pretes, d.aCorriger, d.ouvert]).toEqual([3, 3, true]);
    expect(d.lignes.map((l) => [l.numero, l.probleme, l.montre])).toEqual([[4, "doublon", "Emma P."], [5, "classe_inconnue", "4A"], [6, "enseignant_inconnu", "Inconnue"]]);
    const gardees = JSON.stringify(await p.db.select().from(t.importRows).where(eq(t.importRows.importId, id)));
    expect(gardees).not.toMatch(/Morin|Petit|Perron|Keïta|MORL/);
  });
  it("reste fermé à une autre école", async () => {
    expect(reponse(await autre.action(confirmerImport, { import: id })).etat).toBe("refuse");
    expect(reponse(await autre.action(corrigerLigne, { import: id, ligne: 5, classe: "4e A" })).etat).toBe("refuse");
    await expect(lire((tx, q) => lireImport(tx, q, id), m.autreDirection)).resolves.toMatchObject({ lignes: [], fichier: "" });
  });
  it("se corrige ligne par ligne, puis se confirme une seule fois", async () => {
    expect(reponse(await v.action(corrigerLigne, { import: id, ligne: 4, initiale: "Emma Pe." })).donnees).toEqual({ etat: "corrigee" });
    expect(reponse(await v.action(corrigerLigne, { import: id, ligne: 5, classe: "4B" })).donnees).toEqual({ etat: "encore" });
    expect(reponse(await v.action(corrigerLigne, { import: id, ligne: 5, classe: "4e B" })).donnees).toEqual({ etat: "corrigee" });
    const avant = await eleves();
    // Deux clics en même temps : un seul importe. La ligne 6 reste de côté.
    const [a, b] = await Promise.all([v.action(confirmerImport, { import: id }), v.copie().action(confirmerImport, { import: id })]);
    const donnees = [a, b].map((r) => reponse(r).donnees!);
    expect(donnees.filter((d) => d.etat === "importe")).toEqual([{ etat: "importe", ajoutes: 4, deplaces: 0, deja: 1, ignores: 1, classes: 1 }]);
    expect(donnees.filter((d) => d.etat === "fini")).toHaveLength(1);
    expect(await eleves()).toBe(avant + 4);
    const [c] = await p.db.select().from(t.classes).where(and(eq(t.classes.schoolId, m.ecole), eq(t.classes.name, "5e C")));
    expect(c).toMatchObject({ grade: 5, createdBy: null });
    // Un code valide, comme une classe créée par son enseignant. La direction l'ouvre sans pouvoir le lire.
    const codes = await p.db.select().from(t.classCodes).where(eq(t.classCodes.classId, c!.id));
    expect(codes).toHaveLength(1);
    expect(codes[0]!.code).toMatch(/^[A-Z]{3,12}-\d{4}$/);
    expect(codes[0]!.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(await avecAdulte({ userId: m.bruno, espace: "enseignant" }, (tx) => codeActuel(tx, c!.id))).toBe(codes[0]!.code);
    expect(await lire((tx) => tx.select().from(t.classCodes))).toEqual([]);
    // Une classe qui avait déjà un bon code le garde.
    expect((await p.db.select().from(t.classCodes).where(eq(t.classCodes.classId, m.classeA))).map((x) => x.code)).toEqual([m.codeA]);
    expect((await p.db.select().from(t.classTeachers).where(eq(t.classTeachers.classId, c!.id))).map((x) => x.userId)).toEqual([m.bruno]);
    expect(await p.db.select().from(t.importRows).where(eq(t.importRows.importId, id))).toEqual([]);
  });
  it("le même fichier, relancé, n'ajoute personne deux fois", async () => {
    const avant = await eleves();
    const r = await envoyer(v, LIGNES.slice(0, 3));
    expect(reponse(await v.action(confirmerImport, { import: r.id })).donnees).toMatchObject({ ajoutes: 0, deja: 2, classes: 0 });
    expect(await eleves()).toBe(avant);
  });
  it("s'annule, et refuse un fichier sans les colonnes", async () => {
    const r = await envoyer(v);
    expect((await v.action(annulerImport, { import: r.id })).vers).toBe("/ecole/classes");
    expect(await p.db.select().from(t.importRows).where(eq(t.importRows.importId, r.id))).toEqual([]);
    expect(await envoyer(v, [["Nom", "Code"], ["Roy", "1"]])).toEqual({ etat: "refus", raison: "colonnes" });
  });
});

describe("rentrée : un élève change de classe", () => {
  const tete = ["Prénom", "Initiale", "Classe", "Enseignant"];
  const classe = async (nom: string, annee: number, archivee = false) => {
    const id = uuidV7();
    await p.db.insert(t.classes).values({ id, schoolId: m.ecole, name: nom, grade: annee, schoolYear: "2025-2026", archivedAt: archivee ? new Date() : null });
    return id;
  };
  const eleve = async (prenom: string, annee: number, classId: string, depuis = dans(-400), ecole = m.ecole) => {
    const id = uuidV7();
    await p.db.insert(t.students).values({ id, firstName: prenom, lastInitial: "Z.", grade: annee, schoolId: ecole, origin: "import" });
    await p.db.insert(t.enrollments).values({ classId, studentId: id, createdAt: depuis });
    return id;
  };
  const actives = async (id: string) => (await p.db.select({ classe: t.enrollments.classId }).from(t.enrollments).where(and(eq(t.enrollments.studentId, id), isNull(t.enrollments.leftAt)))).map((x) => x.classe);
  const nommes = async (prenom: string) => (await p.db.select({ id: t.students.id }).from(t.students).where(and(eq(t.students.schoolId, m.ecole), eq(t.students.firstName, prenom)))).length;
  let ancienne: string;
  let troisB: string;
  beforeAll(async () => {
    ancienne = await classe("3e Z", 3);
    troisB = await classe("3e Y", 3, true);
  });

  it("la direction choisit ; l'élève garde son compte et quitte l'ancienne classe", async () => {
    const jade = await eleve("Jade", 3, ancienne);
    const r = await envoyer(v, [tete, ["Jade", "Z.", "4e Z", ""], ["Nouvelle", "Z.", "4e Z", ""]]);
    const d = await lire((tx, q) => lireImport(tx, q, r.id));
    expect([d.pretes, d.aCorriger]).toEqual([1, 1]);
    expect(d.lignes).toEqual([{ numero: 2, probleme: "eleve_connu", montre: "Jade Z., 4e Z", depart: "", choix: [{ valeur: ancienne, nom: "Le même élève, en 3e Z avant" }, { valeur: "nouveau", nom: "Un autre élève" }] }]);
    // L'identifiant de l'élève ne sort jamais.
    expect(JSON.stringify(d)).not.toContain(jade);
    // Une classe qui n'était pas proposée ne désigne personne.
    expect(reponse(await v.action(corrigerLigne, { import: r.id, ligne: 2, connu: m.classeB })).donnees).toEqual({ etat: "encore" });
    expect(reponse(await v.action(corrigerLigne, { import: r.id, ligne: 2, connu: ancienne })).donnees).toEqual({ etat: "corrigee" });
    expect(reponse(await v.action(confirmerImport, { import: r.id })).donnees).toMatchObject({ ajoutes: 1, deplaces: 1, deja: 0 });
    expect(await nommes("Jade")).toBe(1);
    const [apres] = await actives(jade);
    expect((await p.db.select().from(t.classes).where(eq(t.classes.id, apres!)))[0]!.name).toBe("4e Z");
    expect((await p.db.select().from(t.students).where(eq(t.students.id, jade)))[0]!.grade).toBe(4);
    // Le même fichier, relancé, ne demande plus rien.
    const encore = await envoyer(v, [tete, ["Jade", "Z.", "4e Z", ""], ["Nouvelle", "Z.", "4e Z", ""]]);
    expect(reponse(await v.action(confirmerImport, { import: encore.id })).donnees).toMatchObject({ ajoutes: 0, deplaces: 0, deja: 2, ignores: 0 });
  });
  it("sans réponse, la ligne reste de côté : personne n'est fusionné ni recréé", async () => {
    const id = await eleve("Milan", 3, troisB);
    const r = await envoyer(v, [tete, ["Milan", "Z.", "4e Z", ""]]);
    expect(reponse(await v.action(confirmerImport, { import: r.id })).donnees).toMatchObject({ ajoutes: 0, deplaces: 0, ignores: 1 });
    expect([await nommes("Milan"), await actives(id)]).toEqual([1, [troisB]]);
  });
  it("« un autre élève » crée un compte neuf et ne touche pas au premier", async () => {
    const r = await envoyer(v, [tete, ["Milan", "Z.", "4e Z", ""]]);
    expect(reponse(await v.action(corrigerLigne, { import: r.id, ligne: 2, connu: "nouveau" })).donnees).toEqual({ etat: "corrigee" });
    expect(reponse(await v.action(confirmerImport, { import: r.id })).donnees).toMatchObject({ ajoutes: 1, deplaces: 0 });
    expect(await nommes("Milan")).toBe(2);
  });
  it("la classe de l'an dernier, au même nom, demande aussi : un homonyme n'hérite pas du compte", async () => {
    await eleve("Olive", 4, m.classeB);
    const r = await envoyer(v, [tete, ["Olive", "Z.", "4e B", ""]]);
    expect((await lire((tx, q) => lireImport(tx, q, r.id))).lignes.map((l) => l.probleme)).toEqual(["eleve_connu"]);
  });
  it("deux lignes ne prennent pas le même élève, et deux élèves pareils ne sont pas proposés", async () => {
    await eleve("Rose", 3, ancienne);
    const r = await envoyer(v, [tete, ["Rose", "Z.", "4e Z", ""], ["Rose", "Z.", "4e B", ""]]);
    expect(reponse(await v.action(corrigerLigne, { import: r.id, ligne: 2, connu: ancienne })).donnees).toEqual({ etat: "corrigee" });
    // Rose est prise : la deuxième ligne est forcément une autre enfant.
    const d = await lire((tx, q) => lireImport(tx, q, r.id));
    expect([d.pretes, d.aCorriger]).toEqual([2, 0]);
    await eleve("Rose", 3, ancienne);
    const s = await envoyer(v, [tete, ["Rose", "Z.", "4e Z", ""]]);
    expect((await lire((tx, q) => lireImport(tx, q, s.id))).lignes[0]!.choix).toEqual([{ valeur: "nouveau", nom: "Un autre élève" }]);
  });
  it("ne rapproche jamais d'un élève d'une autre école, et la base refuse de le déplacer", async () => {
    const la = uuidV7();
    await p.db.insert(t.classes).values({ id: la, schoolId: m.autreEcole, name: "3e X", grade: 3, schoolYear: "2025-2026" });
    const ailleurs = await eleve("Sacha", 3, la, dans(-400), m.autreEcole);
    const r = await envoyer(v, [tete, ["Sacha", "Z.", "4e Z", ""]]);
    expect((await lire((tx, q) => lireImport(tx, q, r.id))).aCorriger).toBe(0);
    const deplacer = (userId: string, espace: "ecole" | "enseignant", classId: string) => avecAdulte({ userId, espace }, async (tx) => (await tx.execute<{ ok: boolean }>(sql`select app.changer_de_classe(${ailleurs}::uuid, ${classId}::uuid, 4::smallint) as ok`)).rows[0]!.ok);
    expect(await deplacer(m.direction, "ecole", m.classeB)).toBe(false);
    expect(await deplacer(m.direction, "ecole", la)).toBe(false);
    expect(await deplacer(m.anne, "enseignant", m.classeA)).toBe(false);
    expect(await actives(ailleurs)).toEqual([la]);
    const code = (userId: string, classId: string) => avecAdulte({ userId, espace: "ecole" }, async (tx) => (await tx.execute<{ ok: boolean }>(sql`select app.ouvrir_code_classe(${classId}::uuid, 'SAPIN-0001', now() + interval '1 day') as ok`)).rows[0]!.ok);
    expect(await code(m.direction, la)).toBe(false);
  });
});

describe("rapport", () => {
  /** Dix élèves de 5e, trois de 3e et deux de 2e. */
  const ajouter = async (annee: number, nombre: number, percent: number, notion = m.notion, partage: boolean | null = true, minutes = 0) => {
    const classe = uuidV7();
    const [version] = await p.db.select({ id: t.consentVersions.id }).from(t.consentVersions).limit(1);
    await p.db.insert(t.classes).values({ id: classe, schoolId: m.ecole, name: `${annee}e R${uuidV7().slice(-3)}`, grade: annee, schoolYear: "2026-2027" });
    for (let i = 0; i < nombre; i++) {
      const id = uuidV7();
      await p.db.insert(t.students).values({ id, firstName: "Lou", grade: annee, schoolId: m.ecole, origin: "import" });
      await p.db.insert(t.enrollments).values({ classId: classe, studentId: id });
      await p.db.insert(t.skillProgress).values({ studentId: id, skillSlug: notion, classId: classe, percent });
      if (partage !== null) await p.db.insert(t.consents).values({ studentId: id, versionId: version!.id, scope: "partage", granted: partage, signerName: "Parent" });
      if (minutes) await p.db.insert(t.playTime).values({ studentId: id, day: semaine, classId: classe, activity: "jeu", minutes });
    }
  };
  const semaine = decalerJour(lundiDe(maintenant()), -7);
  const minutes = async () => (await lire(lireAccueilEcole)).minutes;
  it("sous dix élèves, un niveau se tait, puis se regroupe sans qu'on puisse le retrouver", async () => {
    await ajouter(5, 10, 80);
    await ajouter(3, 3, 20);
    // 3 élèves de 3e et 1 de 4e : même ensemble, ils sont trop peu. Rien ne dit qu'ils existent.
    const un = await lire(lireRapportEcole);
    expect(un.niveaux.map((n) => [n.cle, n.notions.map((x) => x.taux)])).toEqual([["5", [80]]]);
    await ajouter(2, 6, 50);
    const deux = await lire(lireRapportEcole);
    expect(deux.niveaux.map((n) => n.cle)).toEqual(["5", "autres"]);
    // Aucun nombre d'élèves, aucun total de l'école : deux moyennes ne se soustraient pas.
    expect(JSON.stringify(deux.niveaux)).not.toMatch(/eleves|nombre|total/);
    expect(Object.keys(deux).sort()).toEqual(["niveaux", "pdf", "saison", "utilisateur"]);
  });
  it("une notion travaillée par trois élèves d'un grand niveau ne sort pas non plus", async () => {
    const rare = `rare-${m.marque}`;
    await p.db.insert(t.skills).values({ slug: rare, name: "Rare", subject: "mathematique", position: 2 });
    await ajouter(5, 3, 10, rare);
    expect(JSON.stringify(await lire(lireRapportEcole))).not.toContain("Rare");
  });
  it("un élève dont le parent a refusé le partage, ou n'a rien répondu, ne compte dans aucune moyenne", async () => {
    const avant = (await lire(lireRapportEcole)).niveaux;
    await ajouter(5, 10, 0, m.notion, false);
    await ajouter(5, 10, 0, m.notion, null);
    expect((await lire(lireRapportEcole)).niveaux).toEqual(avant);
  });
  it("le seuil de dix se compte sans eux", async () => {
    await ajouter(6, 9, 70);
    await ajouter(6, 5, 70, m.notion, false);
    expect((await lire(lireRapportEcole)).niveaux.map((n) => n.cle)).not.toContain("6");
    await ajouter(6, 1, 70);
    expect((await lire(lireRapportEcole)).niveaux.find((n) => n.cle === "6")!.notions.map((x) => x.taux)).toEqual([70]);
  });
  it("un parent qui change d'avis retire son enfant du rapport tout de suite", async () => {
    const [un] = await p.db.select({ id: t.students.id, version: t.consents.versionId }).from(t.students).innerJoin(t.consents, eq(t.consents.studentId, t.students.id)).where(and(eq(t.students.schoolId, m.ecole), eq(t.students.grade, 6), eq(t.consents.granted, true))).limit(1);
    await p.db.insert(t.consents).values({ studentId: un!.id, versionId: un!.version, scope: "partage", granted: false, signerName: "Parent" });
    expect((await lire(lireRapportEcole)).niveaux.map((n) => n.cle)).not.toContain("6");
  });
  it("le temps par élève ignore aussi ceux qui ne partagent pas", async () => {
    await ajouter(1, 12, 50, m.notion, true, 200);
    const avant = await minutes();
    expect(avant).toBeGreaterThan(0);
    await ajouter(1, 12, 50, m.notion, false, 600);
    expect(await minutes()).toBe(avant);
    // Moins de dix élèves partagent : aucune moyenne, même dans une grande école.
    const seule = await creerMonde(p);
    const garde = m;
    m = seule;
    await ajouter(4, 7, 50, m.notion, true, 30);
    await ajouter(4, 20, 50, m.notion, false, 30);
    expect((await lire(lireAccueilEcole, seule.direction)).minutes).toBeNull();
    await ajouter(4, 1, 50, m.notion, true, 30);
    // Ana et Ben partagent aussi, sans jeu cette semaine-là : 8 x 30 minutes pour 10 élèves.
    expect((await lire(lireAccueilEcole, seule.direction)).minutes).toBe(24);
    m = garde;
  });
  it("une école de moins de dix élèves n'a pas de moyenne de temps", async () => {
    expect((await lire(lireAccueilEcole, m.autreDirection)).minutes).toBeNull();
  });
});

describe("équipe", () => {
  it("invite, refuse un mauvais courriel, et relance une fois par jour", async () => {
    const neuve = `sophie.${m.marque}@exemple.ca`;
    const r = reponse(await v.action(inviterEquipe, { courriels: `${neuve}\n${m.courriel("anne")}\npas-un-courriel`, role: "enseignant" }));
    expect(r.donnees).toMatchObject({ envoyees: 1, refuses: [{ courriel: m.courriel("anne"), raison: "deja" }, { courriel: "pas-un-courriel", raison: "invalide" }] });
    expect(courrielsDe(neuve)).toHaveLength(1);
    const ligne = (await lire(lireEquipe)).lignes.find((l) => l.nom === neuve)!;
    expect(ligne.statut).toBe("invite");
    expect(reponse(await v.action(relancerInvitation, { invitation: ligne.invitation! })).donnees).toEqual({ etat: "deja" });
    await p.db.update(t.invitations).set({ lastSentAt: dans(-2), createdAt: dans(-3) }).where(eq(t.invitations.id, ligne.invitation!));
    expect(reponse(await v.action(relancerInvitation, { invitation: ligne.invitation! })).donnees).toEqual({ etat: "relance" });
    expect(courrielsDe(neuve)).toHaveLength(2);
  });
  it("change les classes, retire, puis remet avec les mêmes classes", async () => {
    const id = (await lire(lireEquipe)).lignes.find((l) => l.nom === "bruno")!.id;
    expect((await v.action(changerMembre, { membre: id, role: "enseignant", classes: [m.classeA, m.classeB] })).vers).toBe("/ecole/enseignants");
    const siennes = async () => (await p.db.select({ c: t.classTeachers.classId }).from(t.classTeachers).where(eq(t.classTeachers.userId, m.bruno))).map((x) => x.c).sort();
    expect(await siennes()).toEqual([m.classeA, m.classeB].sort());
    const groupe = uuidV7();
    await p.db.insert(t.classes).values({ id: groupe, schoolId: m.ecole, name: "Soutien", grade: 4, schoolYear: "2026-2027", kind: "soutien", createdBy: m.bruno });
    await p.db.insert(t.classTeachers).values({ classId: groupe, userId: m.bruno });
    const r = reponse(await v.action(retirerMembre, { membre: id }));
    expect(r.donnees!.etat).toBe("retire");
    expect(await siennes()).toEqual([]);
    expect(await lire((tx, q) => lireMembre(tx, q, id))).toBeNull();
    expect(reponse(await v.action(remettreMembre, { membre: id, classes: r.donnees!.classes })).donnees).toEqual({ etat: "remis" });
    expect(await siennes()).toEqual([m.classeA, m.classeB, groupe].sort());
  });
  it("ne se retire pas soi-même", async () => {
    const [moi] = await p.db.select({ id: t.memberships.id }).from(t.memberships).where(eq(t.memberships.userId, m.direction));
    expect(reponse(await v.action(retirerMembre, { membre: moi!.id })).etat).toBe("refuse");
  });
});

describe("licence et factures", () => {
  it("demande d'abord l'adresse, puis fait une seule facture au prix du serveur", async () => {
    expect(reponse(await v.action(recevoirFacture, { eleves: "340" })).donnees).toEqual({ etat: "adresse" });
    expect(reponse(await v.action(modifierEcole, { nom: "École d'essai", adresse: "1, rue Neuve, Québec", courriel: "compta@exemple.ca", annee: "septembre_juin" })).etat).toBe("ok");
    const [a, b] = await Promise.all([v.action(recevoirFacture, { eleves: "340", total: "1" }), v.copie().action(recevoirFacture, { eleves: "340" })]);
    expect(a.vers).toMatch(/^\/factures\/ARC-E-\d{4,}$/);
    expect(b.vers).toBe(a.vers);
    const numero = a.vers!.split("/").at(-1)!;
    const f = (await lire((tx, q) => lireFacture(tx, q, numero)))!;
    expect(f).toMatchObject({ statut: "ouverte", total: expect.stringMatching(/^1.954,58/), client: { nom: "École d'essai", adresse: "1, rue Neuve, Québec" } });
    expect(await lire((tx, q) => lireFacture(tx, q, numero), m.autreDirection)).toBeNull();
    // Un autre nombre d'élèves remplace la facture.
    const c = await v.action(recevoirFacture, { eleves: "10" });
    expect(c.vers).not.toBe(a.vers);
    expect((await lire(lireLicence)).factures.map((x) => x.statut)).toEqual(["ouverte"]);
  });
});

describe("accords", () => {
  it("relance les parents sans les nommer, une fois tous les trois jours", async () => {
    const courriel = `parent.neuf.${m.marque}@exemple.ca`;
    const [e] = await p.db.select({ id: t.students.id }).from(t.students).where(and(eq(t.students.schoolId, m.ecole), eq(t.students.firstName, "Lia")));
    const [acc] = await p.db.select({ id: t.consents.versionId }).from(t.consents).where(eq(t.consents.studentId, m.ana)).limit(1);
    await p.db.insert(t.consentRequests).values({ versionId: acc!.id, studentId: e!.id, parentEmail: courriel, requestedBy: m.anne, tokenHash: uuidV7(), sentAt: dans(-5), expiresAt: dans(5) });
    expect((await lire(lireVie)).relances).toBe(1);
    expect(reponse(await v.action(relancerAccords, {})).donnees).toEqual({ etat: "relances", nombre: 1 });
    expect(reponse(await v.action(relancerAccords, {})).donnees).toEqual({ etat: "relances", nombre: 0 });
    expect(courrielsDe(courriel)).toHaveLength(1);
    expect(JSON.stringify(courrielsDe(courriel))).not.toContain("Lia");
  });
  it("le registre compte, sans nom", async () => {
    const texte = await (await v.route(registre)).text();
    expect(texte).toContain("4e A;");
    expect(texte).not.toMatch(/Ana|Cléo|Lia|anne|bruno/);
  });
  it("la direction ne lit aucun élève, même en demandant à la base", async () => {
    const r = await lire((tx) => tx.execute(sql`select id from students`));
    expect(r.rows).toEqual([]);
  });
});
