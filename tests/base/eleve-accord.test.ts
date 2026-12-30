import { and, desc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { t } from "@/server/db";
import { lireAdulte, lireEleve } from "@/server/acces/identite";
import { lireDemande } from "@/server/acces/accords";
import { empreinteImage, nettoyerCode, nouvelleCarte } from "@/server/acces/eleves";
import { visiteCourante } from "@/server/acces/visite";
import { accepter, accorder, ajouterMonEnfant, choisir, donnerCarte, donnerCode, modifierAccord, ouvrirEspace, ouvrirFamille, presenterAccord, presenterInvitation, quitter, quitterEleve, refuser, reprendreAccord, toucher } from "@/server/actions/cpt";
import { supprimerMonCompte } from "@/server/actions/sys";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, eleveConnecte, equipeConnectee } from "./sessions";
import { courrielsDe, Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
});
afterAll(() => p.fermer());
const adulte = (v: Visiteur) => v.lire(async () => lireAdulte(await visiteCourante()));
const eleve = (v: Visiteur) => v.lire(async () => lireEleve(await visiteCourante()));
const image = (id: string, nom: "sapin" | null) => {
  const l = { imageHash: nom && empreinteImage(id, nom), failedImageCount: 0, imageLockedAt: null };
  return p.db.insert(t.studentCredentials).values({ studentId: id, ...l }).onConflictDoUpdate({ target: t.studentCredentials.studentId, set: l });
};
const enClasse = async (id: string) => {
  const v = new Visiteur();
  await v.action(donnerCode, { code: m.codeA });
  expect((await v.action(choisir, { eleve: id })).vers).toBe("/classe/image");
  return v;
};

describe("élève", () => {
  it("lit un code tapé avec un accent, une espace ou sans tiret", () => {
    for (const c of ["ORIGNAL-4827", "orignal 4827", "Orignal4827"]) expect(nettoyerCode(c)).toBe("ORIGNAL-4827");
    expect(nettoyerCode("Forêt–28")).toBe("FORET-28");
    for (const c of ["", "4827", "ORIGNAL", "A' or 1=1 --"]) expect(nettoyerCode(c)).toBeNull();
  });
  it("les prénoms n'apparaissent qu'après un code valide, sans courriel ni nom complet", async () => {
    const v = new Visiteur();
    expect((await v.action(donnerCode, { code: "ORIGNAL-0000" })).reponse).toEqual({ etat: "ok", donnees: { etat: "inconnu" } });
    const r = await v.action(donnerCode, { code: m.codeA });
    expect(r.reponse).toEqual({ etat: "ok", donnees: { etat: "ouverte", code: m.codeA, eleves: [{ id: m.ana, prenom: "Ana", initiale: "K." }, { id: m.cleo, prenom: "Cléo", initiale: "T." }] } });
  });
  it("code et image ouvrent une session de 12 heures", async () => {
    await image(m.ana, "sapin");
    const v = await enClasse(m.ana);
    expect((await v.action(toucher, { image: "sapin" })).vers).toBe("/eleve");
    const e = await eleve(v);
    expect(e?.eleveId).toBe(m.ana);
    expect(e!.expire.getTime() - Date.now()).toBeGreaterThan(11.9 * 3_600_000);
    expect(e!.expire.getTime() - Date.now()).toBeLessThanOrEqual(12 * 3_600_000 + 5000);
    const pirate = v.copie();
    await v.action(quitterEleve);
    expect(await eleve(pirate)).toBeNull();
  });
  it("attaque : essayer les six images ferme l'image à la troisième erreur, l'enseignant est averti", async () => {
    await image(m.cleo, "sapin");
    const v = await enClasse(m.cleo);
    expect((await v.action(toucher, { image: "fleur" })).reponse).toMatchObject({ donnees: { etat: "faux", restants: 2 } });
    // Changer d'appareil ne redonne pas d'essais.
    const w = await enClasse(m.cleo);
    expect((await w.action(toucher, { image: "poisson" })).reponse).toMatchObject({ donnees: { etat: "faux", restants: 1 } });
    expect((await w.action(toucher, { image: "etoile" })).reponse).toMatchObject({ donnees: { etat: "ferme" } });
    expect((await w.action(toucher, { image: "sapin" })).reponse).toMatchObject({ donnees: { etat: "ferme" } });
    expect(await eleve(w)).toBeNull();
    expect(await p.db.select().from(t.notifications).where(and(eq(t.notifications.userId, m.anne), eq(t.notifications.kind, "carte_bloquee")))).toHaveLength(1);
  });
  it("attaque : dix essais simultanés d'image ne donnent pas plus de trois chances", async () => {
    await image(m.cleo, "sapin");
    const v = await Promise.all(Array.from({ length: 10 }, () => enClasse(m.cleo)));
    const r = await Promise.all(v.map((x) => x.action(toucher, { image: "fleur" })));
    expect(r.filter((x) => x.reponse?.etat === "ok" && "restants" in x.reponse.donnees)).toHaveLength(2);
  });
  it("la carte rouvre l'image ; réimprimer annule l'ancienne", async () => {
    const [a, b] = [nouvelleCarte(), nouvelleCarte()];
    await p.db.update(t.studentCredentials).set({ cardHash: a.empreinte }).where(eq(t.studentCredentials.studentId, m.cleo));
    const v = new Visiteur();
    expect((await v.action(donnerCarte, { carte: a.texte })).vers).toBe("/classe/image");
    expect((await v.action(toucher, { image: "bateau" })).vers).toBe("/eleve");
    await p.db.update(t.studentCredentials).set({ cardHash: b.empreinte }).where(eq(t.studentCredentials.studentId, m.cleo));
    expect((await new Visiteur().action(donnerCarte, { carte: a.texte })).reponse).toMatchObject({ donnees: { etat: "inconnue" } });
  });
  it("attaque : le code de classe seul ne permet pas de choisir l'image d'un autre", async () => {
    await image(m.ana, null);
    const v = await enClasse(m.ana);
    expect((await v.action(toucher, { image: "sapin" })).reponse).toMatchObject({ donnees: { etat: "sans_image" } });
  });
  it("attaque : choisir un élève d'une autre classe", async () => {
    const v = new Visiteur();
    await v.action(donnerCode, { code: m.codeA });
    expect((await v.action(choisir, { eleve: m.ben })).vers).toBe("/classe");
    expect((await v.action(toucher, { image: "sapin" })).vers).toBe("/classe");
  });
  it("attaque : 200 essais de code de classe, dix sont lus, puis une pause", async () => {
    const v = new Visiteur();
    let lus = 0;
    let vers: string | null = null;
    for (let i = 0; i < 200; i++) {
      const r = await v.action(donnerCode, { code: `ORIGNAL-${1000 + i}` });
      if (r.reponse) lus++;
      else vers = r.vers;
    }
    expect([lus, vers]).toEqual([10, "/connexion/pause"]);
  });
  it("trois classes de 28 élèves entrent en même temps sur le même réseau, sans blocage", async () => {
    await image(m.ana, "sapin");
    const reseau = new Visiteur().adresse;
    const appareils = Array.from({ length: 84 }, () => Object.assign(new Visiteur(), { adresse: reseau }));
    const r = await Promise.all(
      appareils.map(async (v) => {
        await v.action(donnerCode, { code: m.codeA });
        await v.action(choisir, { eleve: m.ana });
        return (await v.action(toucher, { image: "sapin" })).vers;
      }),
    );
    expect(r.every((x) => x === "/eleve")).toBe(true);
  }, 60_000);
  it("une session d'élève n'ouvre rien chez les adultes, et l'inverse", async () => {
    const { v } = await eleveConnecte(m.ana);
    expect((await v.action(ouvrirFamille)).vers).toBe("/acces-refuse");
    expect((await v.action(supprimerMonCompte, { mot: "SUPPRIMER" })).vers).toBe("/acces-refuse");
  });
});

/** Ce que fait PrfEleves quand l'enseignant envoie la demande. */
async function demande(courriel: string, eleveId = m.ana) {
  const jeton = nouveauJeton();
  const [v] = await p.db.select().from(t.consentVersions).orderBy(desc(t.consentVersions.version)).limit(1);
  await p.db.update(t.consentRequests).set({ status: "annulee" }).where(and(eq(t.consentRequests.studentId, eleveId), eq(t.consentRequests.status, "envoyee")));
  await p.db.insert(t.consentRequests).values({ studentId: eleveId, classId: m.classeA, versionId: v!.id, requestedBy: m.anne, parentEmail: courriel, tokenHash: empreinteJeton(jeton), expiresAt: dans(30) });
  return jeton;
}
const accordsDe = async (id: string) => Object.fromEntries((await p.db.select().from(t.consents).where(eq(t.consents.studentId, id)).orderBy(t.consents.signedAt, t.consents.id)).map((c) => [c.scope, c.granted]));

describe("accord parental", () => {
  it("point par point, une seule fois, avec copie du texte exact", async () => {
    const c = m.courriel("maman");
    const jeton = await demande(c);
    const v = new Visiteur();
    expect((await v.action(presenterAccord, { jeton })).vers).toBe("/accord/demande");
    expect(await v.lire(async () => lireDemande(await visiteCourante()))).toMatchObject({ prenom: "Ana", statut: "envoyee", textes: { compte: "Créer son compte. Prénom, classe, réponses aux jeux et progrès", tournois: "Jouer dans les tournois. Sous un pseudo, avec sa ligue seulement", partage: "Partager ses progrès avec son enseignante. Uniquement pour la classe 4e A" } });
    // Rien n'est coché d'avance : sans geste, pas d'accord.
    expect((await v.action(accorder, { compte: "non", tournois: "non", partage: "non", signataire: "Maman Essai" })).reponse).toMatchObject({ donnees: { etat: "compte_requis" } });
    const envoi = { compte: "oui", tournois: "non", partage: "oui", signataire: "Maman Essai" };
    await Promise.all([v.copie().action(accorder, envoi), v.copie().action(accorder, envoi)]);
    expect(await accordsDe(m.ana)).toEqual({ compte: true, tournois: false, partage: true });
    expect(await p.db.select().from(t.consents).where(and(eq(t.consents.studentId, m.ana), eq(t.consents.signerName, "Maman Essai")))).toHaveLength(3);
    const copie = courrielsDe(c).filter((x) => x.texte.includes("Maman Essai"));
    expect(copie).toHaveLength(1);
    expect(copie[0]!.texte).toContain("Accepté : Créer son compte. Prénom, classe, réponses aux jeux et progrès\nRefusé : Jouer dans les tournois. Sous un pseudo, avec sa ligue seulement\nAccepté : Partager ses progrès avec son enseignante. Uniquement pour la classe 4e A");
    expect(copie[0]!.texte).not.toContain("Ana");
    // Compte neuf : entre directement, et l'enfant est rattaché.
    expect((await v.action(ouvrirEspace, { but: "espace" })).vers).toBe("/famille");
    const s = await adulte(v);
    expect(s).toMatchObject({ etat: "ouverte", adulte: { courriel: c, espaces: ["famille"], nom: "Maman Essai" } });
    expect((await v.action(ouvrirFamille)).vers).toBe("/profils");
  });
  it("attaque : un compte déjà actif ne s'ouvre pas avec le jeton d'un accord", async () => {
    const c = m.courriel("parentana");
    const jeton = await demande(c);
    const v = new Visiteur();
    await v.action(presenterAccord, { jeton });
    await v.action(accorder, { compte: "oui", tournois: "oui", partage: "oui", signataire: "Parent Ana" });
    expect((await v.action(ouvrirEspace, { but: "espace" })).vers).toBe("/connexion/lien-envoye");
    expect((await adulte(v)).etat).toBe("aucune");
  });
  it("attaque : jeton inventé, expiré ou déjà utilisé", async () => {
    const v = new Visiteur();
    expect((await v.action(presenterAccord, { jeton: nouveauJeton() })).reponse).toMatchObject({ donnees: { etat: "morte" } });
    const jeton = await demande(m.courriel("tard"));
    await p.db.update(t.consentRequests).set({ expiresAt: dans(-1) }).where(eq(t.consentRequests.tokenHash, empreinteJeton(jeton)));
    expect((await v.action(presenterAccord, { jeton })).reponse).toMatchObject({ donnees: { etat: "morte" } });
  });
  it("un refus efface le courriel et l'accès, prévient l'enseignant, puis se reprend", async () => {
    await image(m.ana, "sapin");
    const { v: enfant } = await eleveConnecte(m.ana);
    const jeton = await demande(m.courriel("papa"));
    const v = new Visiteur();
    await v.action(presenterAccord, { jeton });
    expect((await v.action(refuser)).vers).toBe("/accord/demande/refus");
    expect(await eleve(enfant)).toBeNull();
    const [q] = await p.db.select().from(t.consentRequests).where(eq(t.consentRequests.tokenHash, empreinteJeton(jeton)));
    expect(q).toMatchObject({ status: "refusee", parentEmail: null });
    expect(await p.db.select().from(t.studentCredentials).where(eq(t.studentCredentials.studentId, m.ana))).toHaveLength(0);
    const avis = await p.db.select().from(t.notifications).where(and(eq(t.notifications.userId, m.anne), eq(t.notifications.screen, "PrfEleves")));
    expect(avis).toHaveLength(1);
    expect(JSON.stringify(avis)).not.toContain("Ana");
    expect((await v.action(reprendreAccord)).vers).toBe("/accord/demande");
    await v.action(accorder, { compte: "oui", tournois: "non", partage: "oui", signataire: "Papa Essai" });
    expect(await accordsDe(m.ana)).toEqual({ compte: true, tournois: false, partage: true });
  });
  it("le retrait ferme la session de l'enfant tout de suite et garde l'ancien accord", async () => {
    const v = await adulteConnecte(m.courriel("parentana"), "famille");
    const { v: enfant } = await eleveConnecte(m.ana);
    expect(await eleve(enfant)).not.toBeNull();
    const avant = (await p.db.select().from(t.consents).where(eq(t.consents.studentId, m.ana))).length;
    expect((await v.action(modifierAccord, { eleve: m.ana, portee: "compte", accorde: "non" })).reponse?.etat).toBe("ok");
    expect(await eleve(enfant)).toBeNull();
    expect(await accordsDe(m.ana)).toEqual({ compte: false, tournois: false, partage: false });
    expect((await p.db.select().from(t.consents).where(eq(t.consents.studentId, m.ana))).length).toBe(avant + 3);
    expect((await v.action(modifierAccord, { eleve: m.ana, portee: "partage", accorde: "oui" })).reponse).toMatchObject({ donnees: { etat: "compte_requis" } });
    expect((await v.action(modifierAccord, { eleve: m.ben, portee: "compte", accorde: "non" })).reponse).toEqual({ etat: "refuse" });
    await v.action(modifierAccord, { eleve: m.ana, portee: "compte", accorde: "oui" });
  });
  it("un parent ajoute son enfant ; sans accord, l'enfant n'entre nulle part ; un refus l'efface", async () => {
    const v = await adulteConnecte(m.courriel("parentben"), "famille");
    const saisie = { prenom: "Théo", annee: "3", naissance: "2018", code: "" };
    expect((await v.action(ajouterMonEnfant, { ...saisie, code: "ORIGNAL-9999" })).reponse).toMatchObject({ donnees: { etat: "code_inconnu" } });
    expect((await v.action(ajouterMonEnfant, { ...saisie, prenom: "<b>x" })).reponse).toMatchObject({ etat: "invalide", champs: { prenom: expect.any(String) } });
    expect((await v.action(ajouterMonEnfant, { ...saisie, code: m.codeA })).vers).toBe("/accord/demande");
    const theo = () => p.db.select().from(t.students).where(and(eq(t.students.createdBy, m.parentBen), eq(t.students.firstName, "Théo")));
    expect(await theo()).toHaveLength(1);
    expect((await new Visiteur().action(donnerCode, { code: m.codeA })).reponse).not.toMatchObject({ donnees: { eleves: expect.arrayContaining([expect.objectContaining({ prenom: "Théo" })]) } });
    expect((await v.action(refuser)).vers).toBe("/accord/demande/refus");
    expect(await theo()).toHaveLength(0);
  });
});

async function inviter(genre: "enseignant" | "direction" | "parent" | "equipe", courriel: string) {
  const jeton = nouveauJeton();
  await p.db.insert(t.invitations).values({ kind: genre, email: courriel, schoolId: genre === "enseignant" || genre === "direction" ? m.ecole : null, studentId: genre === "parent" ? m.ana : null, staffRole: genre === "equipe" ? "support" : null, invitedBy: m.direction, tokenHash: empreinteJeton(jeton), expiresAt: dans(14) });
  return jeton;
}
describe("invitation", () => {
  it("une personne nouvelle entre directement, une seule fois", async () => {
    const c = m.courriel("sophie");
    const jeton = await inviter("enseignant", c);
    const v = new Visiteur();
    expect((await v.action(presenterInvitation, { jeton })).vers).toBe("/invitation/demande");
    expect((await v.action(accepter, { nom: "Sophie Essai" })).vers).toBe("/enseignant");
    expect(await adulte(v)).toMatchObject({ adulte: { espaces: ["enseignant"], nom: "Sophie Essai" } });
    expect((await new Visiteur().action(presenterInvitation, { jeton })).reponse).toMatchObject({ donnees: { etat: "morte" } });
  });
  it("attaque : l'invitation d'un compte actif demande un lien ; un autre compte est refusé", async () => {
    const jeton = await inviter("direction", m.courriel("bruno"));
    const v = new Visiteur();
    await v.action(presenterInvitation, { jeton });
    expect((await v.action(accepter, { nom: "Bruno" })).vers).toBe("/connexion/lien-envoye");
    expect((await adulte(v)).etat).toBe("aucune");
    const w = await adulteConnecte(m.courriel("anne"));
    await w.action(presenterInvitation, { jeton });
    expect((await w.action(accepter, { nom: "Anne" })).reponse).toMatchObject({ donnees: { etat: "autre_compte" } });
    const b = await adulteConnecte(m.courriel("bruno"));
    await b.action(presenterInvitation, { jeton });
    expect((await b.action(accepter, { nom: "Bruno" })).vers).toBe("/ecole");
  });
  it("une invitation de l'équipe passe par la double vérification", async () => {
    const v = new Visiteur();
    await v.action(presenterInvitation, { jeton: await inviter("equipe", m.courriel("nouvelle")) });
    expect((await v.action(accepter, { nom: "Nouvelle Essai" })).vers).toBe("/admin/verification");
  });
});

describe("fermer son compte", () => {
  it("demande le mot exact, ferme toutes les sessions, écrit la date, et le compte ne se rouvre pas", async () => {
    const c = m.courriel("autredirection");
    const [v, w] = [await adulteConnecte(c, "ecole"), await adulteConnecte(c, "ecole")];
    expect((await v.action(supprimerMonCompte, { mot: "supprimer" })).reponse?.etat).toBe("invalide");
    expect((await v.action(supprimerMonCompte, { mot: "SUPPRIMER" })).vers).toBe("/compte/supprimer/confirme");
    expect([(await adulte(v)).etat, (await adulte(w)).etat]).toEqual(["aucune", "fermee"]);
    const [u] = await p.db.select().from(t.users).where(eq(t.users.email, c));
    expect(u!.status).toBe("ferme");
    expect(Math.round((u!.eraseBy!.getTime() - Date.now()) / 86_400_000)).toBe(30);
    expect(courrielsDe(c).at(-1)!.sujet).toMatch(/compte/i);
    await expect(adulteConnecte(c, "ecole")).rejects.toThrow();
  });
  it("un membre de l'équipe ne ferme pas son compte ici", async () => {
    const { v } = await equipeConnectee(m.courriel("finance"));
    expect((await v.action(supprimerMonCompte, { mot: "SUPPRIMER" })).reponse).toMatchObject({ donnees: { etat: "equipe" } });
    await v.action(quitter);
  });
});
it("aucune trace de jeton, de courriel ou de prénom dans le journal", async () => {
  const { rows } = await p.client.query<{ e: string }>("select (to_jsonb(e) - 'email_hmac' - 'network_hmac' - 'request_id')::text e from auth_events e where subject_label is not null");
  expect(rows.some((r) => /Ana|Cléo|@/.test(r.e))).toBe(false);
  expect((await p.db.select({ n: sql`1` }).from(t.auditLog).where(eq(t.auditLog.action, "accord_modifie"))).length).toBeGreaterThan(0);
});
