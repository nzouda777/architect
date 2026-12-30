// Le cadre lui-même, attaqué : le retour après une confirmation, et la clé d'une ligne.
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { definirAction, definirPage } from "@/server/acces/cadre";
import { quitter, verifier, verifierSecours, presenterLien } from "@/server/actions/cpt";
import { t, type Tx } from "@/server/db";
import { creerMonde, proprietaire, type Monde } from "./monde";
import { codeActuel, demander, equipeConnectee } from "./sessions";
import type { Visiteur } from "./visiteur";

let m: Monde;
let admin: Awaited<ReturnType<typeof equipeConnectee>>;
let codes: string[];
const ecrire = async (faire: (db: Awaited<ReturnType<typeof proprietaire>>["db"]) => Promise<unknown>) => {
  const p = await proprietaire();
  await faire(p.db);
  await p.fermer();
};
/** La session reste ouverte ; son code a plus de dix minutes. */
const vieillir = () => ecrire((db) => db.update(t.sessions).set({ mfaAt: new Date(Date.now() - 11 * 60_000) }).where(eq(t.sessions.userId, m.admin)));
beforeAll(async () => {
  const p = await proprietaire();
  m = await creerMonde(p);
  await p.fermer();
  admin = await equipeConnectee(m.courriel("admin"));
  codes = [...admin.codes];
});

const equipe = { genre: "equipe", roles: ["administration"], recente: true } as const;
const grave = definirAction({ nom: "essai.grave", acces: equipe, entree: z.object({}), ecrans: true, operation: async () => ({ fait: true }) });
const pageGrave = definirPage({ nom: "essai.page", acces: equipe }, () => "ouverte");
const depuis = (chemin: string) => ({ "x-chemin": chemin });

describe("retour après une confirmation récente", () => {
  const suiteDe = (vers: string | null) => new URL(vers ?? "", "http://x").searchParams.get("suite");
  it("une page et une action gardent la page de départ, puis le code y ramène", async () => {
    await vieillir();
    expect((await admin.v.page(pageGrave, {}, {}, depuis("/admin/equipe"))).vers).toBe("/admin/verification?confirmer=1&suite=%2Fadmin%2Fequipe");
    const r = await admin.v.action(grave, {}, depuis("/admin/equipe"));
    expect(suiteDe(r.vers)).toBe("/admin/equipe");
    expect((await admin.v.action(verifierSecours, { code: codes.shift()!, suite: suiteDe(r.vers) })).vers).toBe("/admin/equipe");
    // Le geste n'a pas été rejoué : il passe maintenant, si la personne le refait.
    expect((await admin.v.action(grave, {}, depuis("/admin/equipe"))).reponse).toEqual({ etat: "ok", donnees: { fait: true } });
  });
  it.each(["https://pirate.ca", "//pirate.ca", "/\\pirate.ca", "/admin/../../pirate", "/%2F/pirate.ca", "/admin/inconnu-total/x/y", "/admin?x=//pirate.ca", "javascript:alert(1)", "/admin/verification"])("jamais ailleurs : %s", async (chemin) => {
    await vieillir();
    expect((await admin.v.action(grave, {}, depuis(chemin))).vers).toBe("/admin/verification?confirmer=1");
  });
  it.each(["https://pirate.ca/admin", "//pirate.ca/admin", "/famille", "/eleve", "/connexion"])("le champ caché falsifié ne mène pas ailleurs non plus : %s", async (suite) => {
    await ecrire((db) => db.delete(t.rateLimits));
    expect((await admin.v.action(verifierSecours, { code: codes.shift()!, suite })).vers).toBe("/admin");
  });
  it("un mauvais code ne ramène nulle part", async () => {
    const r = await admin.v.action(verifierSecours, { code: "faux-faux", suite: "/admin/equipe" });
    expect(r).toMatchObject({ vers: null, reponse: { donnees: { etat: "faux" } } });
  });
  it("à la connexion, la page demandée survit au lien et au code", async () => {
    const v: Visiteur = admin.v;
    await v.action(quitter);
    const { jeton } = await demander(v, m.courriel("admin"), "enseignant", "/admin/equipe");
    const { vers } = await v.action(presenterLien, { jeton });
    expect(vers).toBe("/admin/verification?suite=%2Fadmin%2Fequipe");
    await ecrire((db) => db.delete(t.rateLimits));
    expect((await v.action(verifier, { code: await codeActuel(admin.secret, 1), suite: suiteDe(vers) })).vers).toBe("/admin/equipe");
  });
});

describe("clé d'une ligne", () => {
  const vus: string[] = [];
  const droit = async (tx: Tx, id: string) => {
    vus.push(id);
    return (await tx.execute(sql`select 1 from game_templates where slug = ${id}`)).rows.length > 0;
  };
  const roles = { genre: "equipe", roles: ["administration"] } as const;
  const parSlug = definirAction({ nom: "essai.slug", acces: roles, entree: z.object({ modele: z.string() }), ligne: { champ: "modele", cle: "slug", droit }, operation: async ({ entree }) => entree.modele });
  const parUuid = definirAction({ nom: "essai.uuid", acces: roles, entree: z.object({ modele: z.string() }), ligne: { champ: "modele", droit }, operation: async () => true });
  const pageSlug = definirPage({ nom: "essai.pageslug", acces: roles, ligne: { champ: "modele", cle: "slug", droit } }, () => "ouverte");
  it("un modèle connu passe, un inconnu est refusé", async () => {
    await ecrire((db) => db.execute(sql`insert into game_templates (slug, name, island_name, subjects_label, archipelago, position) values ('essai-mots', 'a', 'b', 'c', 1, 1) on conflict do nothing`));
    expect((await admin.v.action(parSlug, { modele: "essai-mots" })).reponse).toEqual({ etat: "ok", donnees: "essai-mots" });
    expect((await admin.v.page(pageSlug, { modele: "essai-mots" })).rendu).toBe("ouverte");
    expect((await admin.v.action(parSlug, { modele: "absent" })).reponse).toEqual({ etat: "refuse" });
    expect((await admin.v.page(pageSlug, { modele: "absent" })).introuvable).toBe(true);
  });
  it("une clé mal formée n'atteint jamais la base, et l'UUID reste la règle ailleurs", async () => {
    vus.length = 0;
    for (const modele of ["", "Mots", "mots'--", "../mots", "mots/x", "-mots", "a".repeat(65), ["mots"], null, 7]) {
      expect((await admin.v.action(parSlug, { modele })).reponse, String(modele)).toEqual({ etat: "refuse" });
    }
    expect((await admin.v.action(parUuid, { modele: "essai-mots" })).reponse).toEqual({ etat: "refuse" });
    expect(vus).toEqual([]);
  });
});
