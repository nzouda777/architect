import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { t } from "@/server/db";
import { lireAdulte } from "@/server/acces/identite";
import { cheminInterne } from "@/server/acces/chemins";
import { visiteCourante } from "@/server/acces/visite";
import { reinitialiserDouble } from "@/server/acces/double";
import { ajouterEspace, deconnecterAppareil, deconnecterAutres, demanderConnexion, entrerParLien, inscrire, presenterLien, quitter, renvoyer, verifier, verifierSecours } from "@/server/actions/cpt";
import { empreinteJeton } from "@/server/securite/empreintes";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, codeActuel, demander, equipeConnectee, pardonner } from "./sessions";
import { boite, courrielsDe, jetonDe, Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  await p.db.update(t.users).set({ spaces: ["enseignant"] }).where(eq(t.users.id, m.anne));
});
afterAll(() => p.fermer());

const session = (v: Visiteur) => v.lire(async () => lireAdulte(await visiteCourante()));
const etat = async (v: Visiteur) => (await session(v)).etat;
const anne = () => m.courriel("anne");
let n = 0;
const neuf = (nom = "neuf") => `${nom}${n++}.${m.marque}@exemple.ca`;

describe("lien par courriel", () => {
  it("le navigateur d'origine entre sans bouton ; le témoin est `__Host-`", async () => {
    const v = new Visiteur();
    const d = await demander(v, anne());
    expect(d.vers).toBe("/connexion/lien-envoye");
    expect(await v.action(presenterLien, { jeton: d.jeton })).toMatchObject({ vers: "/enseignant" });
    expect(await etat(v)).toBe("ouverte");
    expect([...v.pot.keys()].every((k) => k.startsWith("__Host-"))).toBe(true);
  });
  it("seule l'empreinte du jeton est en base, et le jeton a 256 bits", async () => {
    const d = await demander(new Visiteur(), anne());
    expect(Buffer.from(d.jeton, "base64url")).toHaveLength(32);
    const { rows } = await p.client.query("select count(*)::int n from verifications where identifier like $1 or value like $1", [`%${d.jeton}%`]);
    expect(rows[0].n).toBe(0);
    expect((await p.db.select().from(t.verifications).where(eq(t.verifications.identifier, `magic-link:${empreinteJeton(d.jeton)}`))).length).toBe(1);
  });
  it("attaque : lien rejoué", async () => {
    const v = new Visiteur();
    const { jeton } = await demander(v, anne());
    await v.action(presenterLien, { jeton });
    const pirate = new Visiteur();
    expect((await pirate.action(entrerParLien, { jeton })).vers).toBe("/connexion/lien-expire");
    expect((await pirate.action(presenterLien, { jeton })).vers).toBe("/connexion/lien-expire");
    expect(await etat(pirate)).toBe("aucune");
  });
  it("attaque : un antivirus ouvre le lien avant la personne, le lien marche encore", async () => {
    const v = new Visiteur();
    const { jeton } = await demander(v, anne());
    const antivirus = new Visiteur();
    for (let i = 0; i < 3; i++) expect((await antivirus.action(presenterLien, { jeton })).reponse).toMatchObject({ etat: "ok", donnees: { etat: "confirmer", courriel: "a•••@exemple.ca" } });
    expect(await etat(antivirus)).toBe("aucune");
    expect((await v.action(presenterLien, { jeton })).vers).toBe("/enseignant");
  });
  it("sur un autre appareil, le bouton « Entrer » ouvre la session", async () => {
    const { jeton } = await demander(new Visiteur(), anne());
    const telephone = new Visiteur();
    expect((await telephone.action(presenterLien, { jeton })).reponse?.etat).toBe("ok");
    expect((await telephone.action(entrerParLien, { jeton })).vers).toBe("/enseignant");
  });
  it("attaque : deux requêtes simultanées sur le même jeton, une seule session", async () => {
    const { jeton } = await demander(new Visiteur(), anne());
    const a = Array.from({ length: 6 }, () => new Visiteur());
    const r = await Promise.all(a.map((v) => v.action(entrerParLien, { jeton })));
    expect(r.filter((x) => x.vers === "/enseignant")).toHaveLength(1);
    expect(r.filter((x) => x.vers === "/connexion/lien-expire")).toHaveLength(5);
  });
  it("un lien de plus de 15 minutes ne marche plus", async () => {
    const v = new Visiteur();
    const { jeton } = await demander(v, anne());
    await p.db.update(t.verifications).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(t.verifications.identifier, `magic-link:${empreinteJeton(jeton)}`));
    expect((await v.action(presenterLien, { jeton })).vers).toBe("/connexion/lien-expire");
    expect((await v.action(renvoyer)).vers).toBe("/connexion/lien-envoye?renvoye=1");
  });
  it("réponse identique que le compte existe ou non", async () => {
    const [a, b] = [new Visiteur(), new Visiteur()];
    await pardonner(anne());
    const connu = await a.action(demanderConnexion, { courriel: anne(), espace: "enseignant" });
    const inconnu = neuf("inconnu");
    const absent = await b.action(demanderConnexion, { courriel: inconnu, espace: "enseignant" });
    expect(connu).toEqual(absent);
    expect([...a.pot.keys()].sort()).toEqual([...b.pot.keys()].sort());
    expect(Object.keys(JSON.parse(a.pot.get("__Host-lien")!))).toEqual(Object.keys(JSON.parse(b.pot.get("__Host-lien")!)));
    // La vérité n'arrive que dans la boîte de courriel, sans lien d'entrée.
    expect(jetonDe(courrielsDe(inconnu)[0])).toBe("");
    expect(courrielsDe(inconnu)[0]!.texte).toContain("/inscription");
  });
  it("durée comparable avec ou sans compte", async () => {
    const mesurer = async (courriel: () => string) => {
      const d: number[] = [];
      for (let i = 0; i < 9; i++) {
        await pardonner(anne());
        const v = new Visiteur();
        // Le travail d'après la réponse ne compte pas : `after` le lance plus tard.
        let fin = 0;
        const debut = performance.now();
        const suite = v.action(async (...args) => {
          try {
            return await demanderConnexion(...args);
          } finally {
            fin = performance.now() - debut;
          }
        }, { courriel: courriel(), espace: "enseignant" });
        await suite;
        d.push(fin);
      }
      return d.sort((x, y) => x - y)[4]!;
    };
    await mesurer(anne);
    const [avec, sans] = [await mesurer(anne), await mesurer(() => neuf("absent"))];
    expect(Math.abs(avec - sans)).toBeLessThan(15);
  });
  it("attaque : en-tête d'adresse falsifié, la limite tient", async () => {
    const v = new Visiteur();
    let ok = 0;
    for (let i = 0; i < 30; i++) if ((await v.action(demanderConnexion, { courriel: neuf("cible"), espace: "famille" }, { "x-forwarded-for": `1.2.3.${i}`, "x-real-ip": `1.2.3.${i}`, forwarded: `for=1.2.3.${i}` })).vers === "/connexion/lien-envoye") ok++;
    expect(ok).toBe(20);
  });
  it("attaque : épuiser les demandes d'un courriel n'enferme pas la personne dehors", async () => {
    const v = await adulteConnecte(m.courriel("bruno"));
    await v.action(quitter);
    for (let i = 0; i < 12; i++) await new Visiteur().action(demanderConnexion, { courriel: m.courriel("bruno"), espace: "enseignant" });
    expect((await new Visiteur().action(demanderConnexion, { courriel: m.courriel("bruno"), espace: "enseignant" })).vers).toBe("/connexion/pause");
    expect((await adulteConnecte(m.courriel("bruno"), "enseignant", v)).pot.size).toBeGreaterThan(0);
    expect(await etat(v)).toBe("ouverte");
  });
  it("attaque : demande venue d'un autre site, ou sans origine", async () => {
    const v = new Visiteur();
    expect((await v.action(demanderConnexion, { courriel: anne(), espace: "enseignant" }, { origin: "https://pirate.ca" })).reponse).toEqual({ etat: "refuse" });
    delete v.entetes.origin;
    expect((await v.action(demanderConnexion, { courriel: anne(), espace: "enseignant" })).reponse).toEqual({ etat: "refuse" });
  });
  it("un compte suspendu n'entre pas et le sait par courriel", async () => {
    const c = m.courriel("parentben");
    await p.db.update(t.users).set({ status: "suspendu" }).where(eq(t.users.email, c));
    const d = await demander(new Visiteur(), c);
    expect(d.jeton).toBe("");
    expect(courrielsDe(c).at(-1)?.texte).toContain("/contact");
    await p.db.update(t.users).set({ status: "actif" }).where(eq(t.users.email, c));
  });
  it("un robot remplit le champ piège : même page, aucun courriel", async () => {
    const c = neuf("robot");
    const avant = boite.length;
    expect((await new Visiteur().action(demanderConnexion, { courriel: c, espace: "enseignant", site_web: "http://x" })).vers).toBe("/connexion/lien-envoye");
    expect(boite.length).toBe(avant);
  });
});

describe("redirection externe", () => {
  it.each(["https://pirate.ca", "//pirate.ca", "/\\pirate.ca", "/%2F/pirate.ca", "/enseignant?x=//pirate.ca", "/enseignant/../../x", "javascript:alert(1)", "/inconnue", "/enseignant\n"])("refuse %j", async (suite) => {
    expect(cheminInterne(suite)).toBeNull();
  });
  it("attaque : la suite falsifiée ramène à l'accueil de la personne", async () => {
    const v = new Visiteur();
    const { jeton } = await demander(v, anne(), "enseignant", "//pirate.ca");
    expect((await v.action(presenterLien, { jeton })).vers).toBe("/enseignant");
    const w = new Visiteur();
    const d = await demander(w, anne(), "enseignant", "/enseignant/defis");
    expect((await w.action(presenterLien, { jeton: d.jeton })).vers).toBe("/enseignant/defis");
    // Un chemin interne, mais d'un espace fermé à cette personne.
    const x = new Visiteur();
    const f = await demander(x, anne(), "enseignant", "/ecole/licence");
    expect((await x.action(presenterLien, { jeton: f.jeton })).vers).toBe("/enseignant");
  });
});

describe("inscription", () => {
  it("crée le compte seulement après le lien, avec l'espace choisi", async () => {
    const c = neuf("camille");
    const v = new Visiteur();
    expect((await v.action(inscrire, { nom: "Camille Essai", courriel: c, espace: "enseignant" })).vers).toBe("/connexion/lien-envoye");
    expect(await p.db.select().from(t.users).where(eq(t.users.email, c))).toHaveLength(0);
    expect((await v.action(presenterLien, { jeton: jetonDe(courrielsDe(c)[0]) })).vers).toBe("/enseignant");
    expect((await p.db.select().from(t.users).where(eq(t.users.email, c)))[0]).toMatchObject({ name: "Camille Essai", spaces: ["enseignant"], emailVerified: true });
  });
  it("attaque : adresse temporaire et sous-domaine", async () => {
    for (const c of ["x@yopmail.com", "x@a.b.mailinator.com"]) {
      const v = new Visiteur();
      expect((await v.action(inscrire, { nom: "Robot Essai", courriel: c, espace: "famille" })).vers).toBe("/inscription");
      expect(JSON.parse(v.pot.get("__Host-refus")!)).toMatchObject({ courriel: c });
      expect(courrielsDe(c)).toHaveLength(0);
    }
  });
  it("attaque : l'espace école ne se choisit pas", async () => {
    expect((await new Visiteur().action(inscrire, { nom: "Faux Directeur", courriel: neuf(), espace: "ecole" })).reponse?.etat).toBe("invalide");
    const v = await adulteConnecte(anne());
    expect((await v.action(ajouterEspace, { espace: "ecole" })).reponse?.etat).toBe("invalide");
  });
  it("arrêt rapide : la personne le sait", async () => {
    await p.db.insert(t.platformSettings).values({ key: "arret.inscription", value: true }).onConflictDoUpdate({ target: t.platformSettings.key, set: { value: true } });
    try {
      expect((await new Visiteur().action(inscrire, { nom: "Trop Tard", courriel: neuf(), espace: "famille" })).reponse).toEqual({ etat: "ok", donnees: { etat: "arrete" } });
    } finally {
      await p.db.delete(t.platformSettings).where(eq(t.platformSettings.key, "arret.inscription"));
    }
  });
});

describe("sessions", () => {
  it("attaque : session volée après déconnexion", async () => {
    const v = await adulteConnecte(anne());
    const pirate = v.copie();
    expect(await etat(pirate)).toBe("ouverte");
    await v.action(quitter);
    expect(await etat(pirate)).toBe("fermee");
    expect((await pirate.action(deconnecterAutres, { espace: "enseignant" })).vers).toBe("/connexion/session-fermee");
  });
  it("7 jours d'inactivité ou 30 jours en tout ferment la session", async () => {
    const v = await adulteConnecte(anne());
    const s = await session(v);
    const id = s.etat === "ouverte" ? s.adulte.sessionId : "";
    await p.db.update(t.sessions).set({ lastActiveAt: sql`now() - interval '6 days'` }).where(eq(t.sessions.id, id));
    expect(await etat(v)).toBe("ouverte");
    await p.db.update(t.sessions).set({ lastActiveAt: sql`now() - interval '7 days 1 minute'` }).where(eq(t.sessions.id, id));
    expect(await etat(v)).toBe("fermee");
    const w = await adulteConnecte(anne());
    const s2 = await session(w);
    const id2 = s2.etat === "ouverte" ? s2.adulte.sessionId : "";
    const [l] = await p.db.select().from(t.sessions).where(eq(t.sessions.id, id2));
    expect(Math.round((l!.expiresAt.getTime() - l!.createdAt.getTime()) / 86_400_000)).toBe(30);
    await p.db.update(t.sessions).set({ expiresAt: sql`now() - interval '1 second'` }).where(eq(t.sessions.id, id2));
    expect(await etat(w)).toBe("fermee");
  });
  it("aucune adresse réseau ni navigateur complet dans la table des sessions", async () => {
    await adulteConnecte(anne());
    const l = await p.db.select().from(t.sessions).where(eq(t.sessions.userId, m.anne));
    expect(l.every((s) => !s.ipAddress && !s.userAgent && s.deviceLabel === "Chrome sur Windows")).toBe(true);
  });
  it("un nouvel appareil est prévenu par courriel, pas le premier ni le même", async () => {
    const c = m.courriel("direction");
    const avis = () => courrielsDe(c).filter((x) => /appareil/i.test(x.sujet)).length;
    const v = await adulteConnecte(c, "ecole");
    await v.action(quitter);
    await adulteConnecte(c, "ecole", v);
    expect(avis()).toBe(0);
    await adulteConnecte(c, "ecole");
    expect(avis()).toBe(1);
  });
  it("déconnecte un appareil, puis tous les autres, jamais celui d'un autre", async () => {
    const [a, b, c] = [await adulteConnecte(anne()), await adulteConnecte(anne()), await adulteConnecte(anne())];
    const sb = await session(b);
    const idB = sb.etat === "ouverte" ? sb.adulte.sessionId : "";
    const intrus = await adulteConnecte(m.courriel("parentana"), "famille");
    expect((await intrus.action(deconnecterAppareil, { session: idB, espace: "famille" })).vers).toBe("/acces-refuse");
    expect(await etat(b)).toBe("ouverte");
    expect((await a.action(deconnecterAppareil, { session: idB, espace: "enseignant" })).vers).toBe("/enseignant/compte/appareils");
    expect(await etat(b)).toBe("fermee");
    await a.action(deconnecterAutres, { espace: "enseignant" });
    expect([await etat(a), await etat(c)]).toEqual(["ouverte", "fermee"]);
  });
});

describe("équipe Architect", () => {
  it("rien ne s'ouvre avant la double vérification, et le jeton de session change après", async () => {
    const v = new Visiteur();
    const { jeton } = await demander(v, m.courriel("admin"));
    expect((await v.action(presenterLien, { jeton })).vers).toBe("/admin/verification");
    expect((await v.action(ajouterEspace, { espace: "famille" })).vers).toBe("/admin/verification");
    const { v: w, secret } = await equipeConnectee(m.courriel("admin"), v);
    const s = await session(w);
    expect(s).toMatchObject({ etat: "ouverte", adulte: { roles: ["administration"], mfaLe: expect.any(Date) } });
    // Un témoin copié avant le code ne vaut plus rien après. La double vérification est redemandée à chaque connexion.
    const x = new Visiteur();
    const d = await demander(x, m.courriel("admin"));
    expect((await x.action(presenterLien, { jeton: d.jeton })).vers).toBe("/admin/verification");
    const avant = x.copie();
    expect((await x.action(verifier, { code: await codeActuel(secret, 1) })).vers).toBe("/admin");
    expect([await etat(avant), await etat(x)]).toEqual(["fermee", "ouverte"]);
    const id = s.etat === "ouverte" ? s.adulte.sessionId : "";
    await p.db.update(t.sessions).set({ lastActiveAt: sql`now() - interval '31 minutes'` }).where(eq(t.sessions.id, id));
    expect(await etat(w)).toBe("fermee");
  });
  it("8 heures au plus pour l'équipe", async () => {
    const { v } = await equipeConnectee(m.courriel("finance"));
    const s = await session(v);
    const id = s.etat === "ouverte" ? s.adulte.sessionId : "";
    await p.db.update(t.sessions).set({ createdAt: sql`now() - interval '8 hours 1 minute'` }).where(eq(t.sessions.id, id));
    expect(await etat(v)).toBe("fermee");
  });
  it("attaque : 200 essais de code à six chiffres, cinq seulement sont vérifiés", async () => {
    const { v, secret } = await equipeConnectee(m.courriel("support"));
    let verifies = 0;
    for (let i = 0; i < 200; i++) if ((await v.action(verifier, { code: String(i).padStart(6, "0") })).reponse?.etat === "ok") verifies++;
    expect(verifies).toBe(5);
    // Même le bon code attend la fin de la pause. La session, elle, reste ouverte.
    expect((await v.action(verifier, { code: await codeActuel(secret) })).vers).toBe("/connexion/pause");
    expect(Number(v.pot.get("__Host-pause")) - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(await etat(v)).toBe("ouverte");
  });
  it("attaque : un code déjà utilisé ne resert pas ; un code de secours sert une fois", async () => {
    const { v, secret, codes } = await equipeConnectee(m.courriel("relecture"));
    expect((await v.action(verifier, { code: await codeActuel(secret) })).reponse).toMatchObject({ donnees: { etat: "faux" } });
    expect(codes).toHaveLength(10);
    expect((await v.action(verifierSecours, { code: codes[0]! })).vers).toBe("/admin");
    expect((await v.action(verifierSecours, { code: codes[0]! })).reponse).toMatchObject({ donnees: { etat: "faux" } });
    expect(courrielsDe(m.courriel("relecture")).at(-1)?.texte).toContain("9");
    await reinitialiserDouble(m.relecture);
    expect(await etat(v)).toBe("fermee");
  });
  it("une personne ordinaire n'atteint pas la double vérification", async () => {
    const v = await adulteConnecte(anne());
    expect((await v.action(verifier, { code: "123456" })).vers).toBe("/acces-refuse");
  });
});

it("le journal garde chaque essai, sans jeton ni courriel complet", async () => {
  const l = await p.db.select().from(t.authEvents).where(and(eq(t.authEvents.userId, m.anne)));
  expect(new Set(l.map((x) => x.reason))).toEqual(new Set(["lien_demande", "reussi"]));
  const { rows } = await p.client.query("select count(*)::int n from auth_events e where e::text like $1", [`%${m.marque}@%`]);
  expect(rows[0].n).toBe(0);
});
