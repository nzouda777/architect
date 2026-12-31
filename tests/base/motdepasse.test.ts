// Courriel et mot de passe, puis code par courriel. Un mot de passe volé seul n'ouvre rien.
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import verification from "@/app/admin/verification/page";
import { lireAdulte } from "@/server/acces/identite";
import { visiteCourante } from "@/server/acces/visite";
import { changerMotDePasse, entrerParCode, entrerParMotDePasse, preparerDouble, presenterLien, verifierMotDePasse } from "@/server/actions/cpt";
import { afficher, consoleOuverte } from "@/server/courrier/console";
import { avecEleve, t } from "@/server/db";
import { inscription } from "./equipe-b";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, demander, equipeConnectee, pardonner } from "./sessions";
import { courrielsDe, Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
const MOT = "sapin rouge matin";
const etat = (v: Visiteur) => v.lire(async () => lireAdulte(await visiteCourante()));
const anne = () => m.courriel("anne");
const codeDe = (a: string) => /: (\d{6})\n/.exec(courrielsDe(a).filter((c) => c.sujet === "Votre code pour entrer").at(-1)?.texte ?? "")?.[1] ?? "";
const autreCode = (c: string) => String((Number(c) + 1) % 1_000_000).padStart(6, "0");
const essayer = (v: Visiteur, courriel: string, motDePasse = MOT) => v.action(entrerParMotDePasse, { courriel, motDePasse, espace: "enseignant" });

beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  const v = await adulteConnecte(anne());
  expect((await v.action(changerMotDePasse, { motDePasse: MOT })).reponse).toMatchObject({ etat: "ok", donnees: { etat: "change" } });
  const { v: admin } = await equipeConnectee(m.courriel("admin"));
  expect((await admin.action(changerMotDePasse, { motDePasse: MOT })).reponse).toMatchObject({ etat: "ok", donnees: { etat: "change" } });
});
beforeEach(() => pardonner(anne()));
afterAll(() => p.fermer());

describe("entrer", () => {
  it("mot de passe, puis code : la session s'ouvre, et le code ne ressert pas", async () => {
    const v = new Visiteur();
    expect((await essayer(v, anne())).vers).toBe("/connexion/code");
    expect((await etat(v)).etat).toBe("aucune");
    const code = codeDe(anne());
    const copie = v.copie();
    expect((await v.action(entrerParCode, { code })).vers).toBe("/enseignant");
    expect((await etat(v)).etat).toBe("ouverte");
    expect((await copie.action(entrerParCode, { code })).vers).toBe("/connexion");
    expect((await etat(copie)).etat).toBe("aucune");
  });
  it("attaque : le code lu par quelqu'un d'autre ne sert pas dans son navigateur", async () => {
    await essayer(new Visiteur(), anne());
    const pirate = new Visiteur();
    expect((await pirate.action(entrerParCode, { code: codeDe(anne()) })).vers).toBe("/connexion");
  });
  it("attaque : essayer des codes ferme le navigateur, même pour le bon code", async () => {
    const v = new Visiteur();
    await essayer(v, anne());
    const bon = codeDe(anne());
    for (let i = 0; i < 5; i++) expect((await v.action(entrerParCode, { code: autreCode(bon) })).reponse).toMatchObject({ donnees: { etat: "faux" } });
    expect((await v.action(entrerParCode, { code: bon })).vers).toBe("/connexion/pause");
    expect((await etat(v)).etat).toBe("aucune");
  });
  it("même réponse : mauvais mot, compte inconnu, compte sans mot de passe, compte suspendu ; aucun code ne part", async () => {
    await p.db.insert(t.users).values({ name: "Ferme", email: m.courriel("ferme"), emailCanonical: m.courriel("ferme"), emailVerified: true, status: "suspendu" });
    const avant = courrielsDe(m.courriel("bruno")).length;
    for (const [courriel, mot] of [[anne(), "autre chose ici"], [m.courriel("personne"), MOT], [m.courriel("bruno"), MOT], [m.courriel("ferme"), MOT], ["pas une adresse", MOT]] as const)
      expect((await essayer(new Visiteur(), courriel, mot)).reponse, courriel).toEqual({ etat: "ok", donnees: { etat: "mot_faux" } });
    expect(courrielsDe(m.courriel("bruno")).length).toBe(avant);
  });
  it("attaque : deviner le mot de passe bloque l'inconnu, pas l'appareil de la personne", async () => {
    const connu = await adulteConnecte(anne());
    const pirate = new Visiteur();
    for (let i = 0; i < 6; i++) await essayer(pirate, anne(), `essai numero ${i}`);
    expect((await essayer(pirate, anne())).vers).toBe("/connexion/pause");
    await pardonner(anne());
    expect((await essayer(connu, anne())).vers).toBe("/connexion/code");
  });
  it("compte suspendu entre les deux étapes : le code n'ouvre rien", async () => {
    const v = await adulteConnecte(anne());
    await pardonner(anne());
    expect((await essayer(v, anne())).vers).toBe("/connexion/code");
    v.pot.delete("__Host-architect.session_token");
    await p.db.update(t.users).set({ status: "suspendu" }).where(eq(t.users.id, m.anne));
    expect((await v.action(entrerParCode, { code: codeDe(anne()) })).reponse).toMatchObject({ donnees: { etat: "compte_ferme" } });
    await p.db.update(t.users).set({ status: "actif" }).where(eq(t.users.id, m.anne));
    expect((await etat(v)).etat).toBe("aucune");
  });
});

describe("choisir son mot de passe", () => {
  it("refuse trop court et devinable ; la base ne garde qu'une empreinte ; les autres appareils sortent", async () => {
    const v = await adulteConnecte(anne());
    const autre = await adulteConnecte(anne());
    expect((await v.action(changerMotDePasse, { motDePasse: "court" })).reponse?.etat).toBe("invalide");
    for (const mot of ["aaaaaaaaaaaa", "motdepasse2026", "Architect-2026"]) expect((await v.action(changerMotDePasse, { motDePasse: mot })).reponse).toMatchObject({ donnees: { etat: "devinable" } });
    expect((await v.action(changerMotDePasse, { motDePasse: MOT })).reponse).toMatchObject({ donnees: { etat: "change" } });
    const [l] = await p.db.select().from(t.accounts).where(and(eq(t.accounts.userId, m.anne), eq(t.accounts.providerId, "credential")));
    expect(l!.password).not.toContain("sapin");
    expect((await etat(v)).etat).toBe("ouverte");
    expect((await etat(autre)).etat).not.toBe("ouverte");
    expect(courrielsDe(anne()).at(-1)!.sujet).toBe("Votre mot de passe Architect a changé");
  });
  it("la base refuse un mot de passe hors de ce chemin", async () => {
    await expect(p.db.insert(t.accounts).values({ accountId: "x", providerId: "google", userId: m.anne, password: "x" })).rejects.toThrow();
  });
});

describe("équipe", () => {
  const admin = () => m.courriel("admin");
  it("mot de passe et code ouvrent l'administration, sans application", async () => {
    await pardonner(admin());
    const v = new Visiteur();
    await essayer(v, admin());
    expect((await v.action(entrerParCode, { code: codeDe(admin()) })).vers).toBe("/admin");
  });
  it("attaque : un lien seul ne suffit pas, ni pour entrer, ni pour changer le mot de passe", async () => {
    await p.db.delete(t.twoFactor).where(eq(t.twoFactor.userId, m.admin));
    await p.db.update(t.users).set({ twoFactorEnabled: false }).where(eq(t.users.id, m.admin));
    const v = new Visiteur();
    const { jeton } = await demander(v, admin());
    expect((await v.action(presenterLien, { jeton })).vers).toBe("/admin/verification");
    expect((await v.action(changerMotDePasse, { motDePasse: "nouveau mot volé" })).reponse).toMatchObject({ etat: "verification" });
    // Sa boîte de courriel volée ne permet pas non plus d'ajouter sa propre application.
    expect((await v.action(preparerDouble)).reponse).toMatchObject({ etat: "ok", donnees: { etat: "deja" } });
    expect((await v.page(verification)).vers).toBeNull();
    expect((await v.action(verifierMotDePasse, { motDePasse: "pas le bon" })).reponse).toMatchObject({ donnees: { etat: "faux" } });
    expect((await v.action(verifierMotDePasse, { motDePasse: MOT })).vers).toBe("/admin");
  });
});

it("console : le code pour tous avec l'adresse masquée, le lien pour les seuls comptes inventés", async () => {
  vi.stubEnv("VITEST", "");
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  afficher("codeConnexion", "vraie.personne@ecole.ca", "123456");
  expect(log.mock.calls.flat().join()).toContain("123456");
  expect(log.mock.calls.flat().join()).not.toContain("vraie.personne");
  log.mockRestore();
  vi.unstubAllEnvs();
  expect(consoleOuverte("lien", "nadia@exemple.ca")).toBe(true);
});

it("attaque : un élève dit qu'il est prêt, mais ne se met pas finaliste et ne change pas son pseudo", async () => {
  const x = await inscription(m);
  const changer = (valeurs: Partial<typeof t.tournamentEntries.$inferInsert>) => avecEleve(m.ana, (tx) => tx.update(t.tournamentEntries).set(valeurs).where(eq(t.tournamentEntries.id, x.id)).returning({ id: t.tournamentEntries.id }));
  expect(await changer({ readyAt: new Date() })).toHaveLength(1);
  for (const triche of [{ finalist: true }, { pseudo: "Roi" }, { checkStatus: "ok" as const, checkReason: null }]) await expect(changer(triche)).rejects.toThrow();
  const [apres] = await p.db.select().from(t.tournamentEntries).where(eq(t.tournamentEntries.id, x.id));
  expect(apres).toMatchObject({ finalist: false, checkStatus: "a_verifier" });
  expect(apres!.readyAt).not.toBeNull();
});
