// AdmSecurite et AdmDomaines : ce que l'équipe voit et règle, et le CSV.
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { GET as exporter } from "@/app/admin/journal/connexions/export/route";
import { changerDomaine, changerRegle, debloquerCompte, oterDomaine, reglerAlerte, testerAdresse } from "@/server/actions/admin";
import { corrigerCourriel, demanderConnexion, inscrire } from "@/server/actions/cpt";
import { t } from "@/server/db";
import { enCsv } from "@/server/securite/csv";
import { creerMonde, proprietaire, type Monde } from "./monde";
import { adulteConnecte, equipeConnectee } from "./sessions";
import { courrielsDe, jetonDe, Visiteur } from "./visiteur";

let m: Monde;
let admin: Visiteur;
beforeAll(async () => {
  const p = await proprietaire();
  m = await creerMonde(p);
  await p.fermer();
  admin = (await equipeConnectee(m.courriel("admin"))).v;
});
const lireDb = async <T,>(faire: (db: Awaited<ReturnType<typeof proprietaire>>["db"]) => Promise<T>) => {
  const p = await proprietaire();
  try {
    return await faire(p.db);
  } finally {
    await p.fermer();
  }
};
const essayer = (courriel: string, v = new Visiteur()) => v.action(demanderConnexion, { courriel, espace: "enseignant" });

describe("domaines", () => {
  it("un domaine refusé par l'équipe ferme aussi ses sous-domaines, puis se rouvre", async () => {
    expect((await essayer(`a@sous.${m.marque}.exemple.ca`)).vers).toBe("/connexion/lien-envoye");
    await admin.action(changerDomaine, { domaine: `@${m.marque}.exemple.ca`, regle: "refuse" });
    expect((await essayer(`a@sous.${m.marque}.exemple.ca`)).vers).toBe("/inscription");
    expect((await admin.action(testerAdresse, { courriel: `a@${m.marque}.exemple.ca` })).reponse).toMatchObject({ donnees: { resultat: "temporaire" } });
    await admin.action(oterDomaine, { domaine: `${m.marque}.exemple.ca` });
    expect((await essayer(`a@sous.${m.marque}.exemple.ca`)).vers).toBe("/connexion/lien-envoye");
  });
  it("refuse un texte qui n'est pas un domaine", async () => expect((await admin.action(changerDomaine, { domaine: "pas un domaine", regle: "refuse" })).reponse).toMatchObject({ etat: "invalide" }));
  it("une règle éteinte puis rallumée change vraiment le contrôle", async () => {
    await admin.action(changerRegle, { regle: "temporaires", actif: false });
    const sans = await admin.action(testerAdresse, { courriel: "a@yopmail.com" });
    await admin.action(changerRegle, { regle: "temporaires", actif: true });
    expect((await admin.action(testerAdresse, { courriel: "a@yopmail.com" })).reponse).toMatchObject({ donnees: { resultat: "temporaire" } });
    expect(sans.reponse).not.toMatchObject({ donnees: { resultat: "temporaire" } });
  });
  it("chaque geste est au journal de l'équipe", async () => {
    const l = await lireDb((db) => db.select({ a: t.auditLog.action }).from(t.auditLog).where(eq(t.auditLog.actorId, m.admin)));
    expect(l.map((x) => x.a)).toEqual(expect.arrayContaining(["domaine_refuse", "domaine_retire", "regle_courriel_modifiee"]));
  });
});

it("corriger une adresse temporaire garde l'inscription", async () => {
  const v = new Visiteur();
  expect((await v.action(inscrire, { nom: "Aline Essai", courriel: "aline@yopmail.com", espace: "enseignant" })).vers).toBe("/inscription");
  const bon = `aline-${m.marque}@exemple.ca`;
  expect((await v.action(corrigerCourriel, { courriel: bon })).vers).toBe("/connexion/lien-envoye");
  expect(jetonDe(courrielsDe(bon).at(-1))).not.toBe("");
  expect(v.pot.get("__Host-refus")).toBeFalsy();
});

describe("alertes et blocages", () => {
  const alerte = (reseau: string) => lireDb(async (db) => (await db.insert(t.securityAlerts).values({ kind: "reseau_plusieurs_comptes", networkHmac: reseau, networkPrefix: "203.0.113.x", details: { essais: 90, comptes: 12, minutes: 5 } }).returning())[0]!.id);
  it("bloquer un réseau dure 24 heures, pas plus", async () => {
    const reseau = `bloque-${m.marque}`;
    expect((await admin.action(reglerAlerte, { alerte: await alerte(reseau), choix: "bloquer" })).vers).toBe("/admin/journal/connexions");
    const [b] = await lireDb((db) => db.select().from(t.networkBlocks).where(eq(t.networkBlocks.networkHmac, reseau)));
    expect(b!.endsAt.getTime() - b!.startsAt.getTime()).toBe(86_400_000);
  });
  it("une école connue ne se bloque pas", async () => {
    const reseau = `ecole-${m.marque}`;
    await admin.action(reglerAlerte, { alerte: await alerte(reseau), choix: "ecole" });
    expect((await admin.action(reglerAlerte, { alerte: await alerte(reseau), choix: "bloquer" })).reponse).toMatchObject({ donnees: { etat: "ecole_connue" } });
  });
  it.each([["un appareil inconnu", false], ["son appareil habituel", true]] as const)("débloquer rend ses essais à une personne, depuis %s", async (_, habituel) => {
    const qui = habituel ? "bruno" : "anne";
    const courriel = m.courriel(qui);
    const v = habituel ? await adulteConnecte(courriel) : new Visiteur();
    let vers: string | null = null;
    for (let i = 0; i < 5; i++) vers = (await essayer(courriel, v)).vers;
    expect(vers).toBe("/connexion/pause");
    const [ligne] = await lireDb((db) => db.select({ id: t.authEvents.id }).from(t.authEvents).where(and(eq(t.authEvents.reason, "trop_dessais"), eq(t.authEvents.userId, m[qui]))));
    expect((await admin.action(debloquerCompte, { tentative: ligne!.id })).reponse).toMatchObject({ donnees: { etat: "debloque" } });
    expect((await essayer(courriel, v)).vers).toBe("/connexion/lien-envoye");
  });
});

describe("export", () => {
  it("ne contient ni courriel complet ni adresse réseau complète", async () => {
    const r = await admin.route(exporter);
    const texte = await r.text();
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(texte.split("\r\n").length).toBeGreaterThan(3);
    expect(texte).not.toContain(m.courriel("bruno"));
    expect(texte).not.toMatch(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
  });
  it("une cellule ne devient jamais une formule", () => {
    const texte = enCsv([["=1+1", "+1", "-1", "@x", "\tx", 'a"b', "a;b", -3, null]]);
    expect(texte).toBe("\uFEFF'=1+1;'+1;'-1;'@x;'\tx;\"a\"\"b\";\"a;b\";-3;\r\n");
  });
});
