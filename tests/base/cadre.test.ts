// Le cadre lui-même, attaqué : le retour après une confirmation, et la clé d'une ligne.
import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { dansTransaction, definirAction, definirPage, type Contexte } from "@/server/acces/cadre";
import { quitter, verifier, verifierSecours, presenterLien } from "@/server/actions/cpt";
import { avecSysteme, t, uuidV7, type Tx } from "@/server/db";
import { creerMonde, proprietaire, type Monde } from "./monde";
import { codeActuel, demander, equipeConnectee } from "./sessions";
import { Visiteur } from "./visiteur";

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

describe("option « hors transaction »", () => {
  const roles = { genre: "equipe", roles: ["administration"] } as const;
  type C = Contexte<typeof roles, { ecole: string; mot: string }>;
  const DEMANDES = 12;
  /** Attend que toutes les demandes soient entrées ensemble dans l'opération. */
  const rendezVous = () => {
    let entres = 0;
    let ouvrir!: () => void;
    const porte = new Promise<void>((r) => (ouvrir = r));
    return {
      entrer: async (): Promise<number> => {
        if (++entres === DEMANDES) ouvrir();
        await Promise.race([porte, new Promise((r) => setTimeout(r, 3000))]);
        return entres;
      },
    };
  };
  const vus: string[] = [];
  const ligne = {
    champ: "ecole",
    droit: async (tx: Tx, id: string) => {
      vus.push("droit");
      return (await tx.select({ id: t.schools.id }).from(t.schools).where(eq(t.schools.id, id))).length > 0;
    },
  };
  const entree = z.object({ ecole: z.uuid(), mot: z.string().min(2).transform((v) => (vus.push("validation"), v)) });
  const traces = async (action: string) => {
    const p = await proprietaire();
    const l = await p.db.select().from(t.auditLog).where(eq(t.auditLog.action, action));
    await p.fermer();
    return l;
  };
  const pardon = () => ecrire((db) => db.delete(t.rateLimits));
  const lente = (nom: string, horsTransaction: boolean, attendre: () => Promise<number>) => definirAction({ nom, acces: roles, horsTransaction, entree: z.object({}), operation: attendre });

  it("plus de demandes que de connexions : toutes attendent Stripe en même temps, et la base répond encore", async () => {
    await pardon();
    const r = rendezVous();
    const action = lente("essai.lente", true, async () => {
      const n = await r.entrer();
      // Pendant l'attente, une autre personne lit la base sans délai.
      await avecSysteme("essai", (tx) => tx.execute(sql`select 1`));
      return n;
    });
    const l = await Promise.all(Array.from({ length: DEMANDES }, () => admin.v.action(action)));
    expect(l.map((x) => x.reponse)).toEqual(Array.from({ length: DEMANDES }, () => ({ etat: "ok", donnees: DEMANDES })));
  });
  it("sans l'option, cinq demandes gardent les cinq connexions : les autres n'entrent pas", async () => {
    await pardon();
    const r = rendezVous();
    let premiers = 0;
    const action = lente("essai.tenue", false, async () => {
      const n = await r.entrer();
      premiers ||= n;
      return n;
    });
    await Promise.all(Array.from({ length: DEMANDES }, () => admin.v.action(action)));
    expect(premiers).toBeLessThanOrEqual(5);
  }, 30_000);
  it("même ordre : droit, validation, limite, opération, journal ; aucune transaction dans l'opération", async () => {
    await pardon();
    vus.length = 0;
    const action = definirAction({
      nom: "essai.ordre",
      acces: roles,
      horsTransaction: true,
      ligne,
      entree,
      limite: { action: "compte.sensible", cles: ({ qui }: { qui: { userId: string } }) => (vus.push("limite"), { compte: qui.userId }) },
      operation: async ({ tx }: C) => (vus.push(`operation:${String(tx)}`), true),
      journal: () => (vus.push("journal"), { action: "essai_ordre" }),
    });
    expect((await admin.v.action(action, { ecole: m.ecole, mot: "oui" })).reponse).toEqual({ etat: "ok", donnees: true });
    expect(vus).toEqual(["droit", "validation", "limite", "operation:null", "journal"]);
    expect(await traces("essai_ordre")).toMatchObject([{ actorId: m.admin, actorKind: "equipe" }]);
    vus.length = 0;
    expect((await admin.v.action(action, { ecole: uuidV7(), mot: "x" })).reponse).toEqual({ etat: "refuse" });
    expect(vus).toEqual(["droit"]);
    vus.length = 0;
    expect((await admin.v.action(action, { ecole: m.ecole, mot: "x" })).reponse).toMatchObject({ etat: "invalide" });
    expect(vus).toEqual(["droit"]);
  });
  it("sans session ou sans le bon rôle, rien n'est lu ni joué", async () => {
    vus.length = 0;
    const action = definirAction({ nom: "essai.ferme", acces: roles, horsTransaction: true, ligne, entree, operation: async () => (vus.push("operation"), true) });
    expect((await new Visiteur().action(action, { ecole: m.ecole, mot: "oui" })).reponse).toEqual({ etat: "session" });
    const finance = await equipeConnectee(m.courriel("finance"));
    expect((await finance.v.action(action, { ecole: m.ecole, mot: "oui" })).reponse).toEqual({ etat: "refuse" });
    expect(vus).toEqual([]);
  });
  it("le dernier geste s'écrit sous l'identité de la personne, avec son journal, ou pas du tout", async () => {
    await pardon();
    const geste = (nom: string, casser: boolean) =>
      definirAction({
        nom,
        acces: roles,
        horsTransaction: true,
        entree: z.object({}),
        operation: async () =>
          dansTransaction<typeof roles, string>(async (tx) => {
            await tx.insert(t.schoolFollowups).values({ schoolId: m.ecole, kind: "note", body: nom, happenedOn: "2026-12-30", createdBy: m.admin });
            return (await tx.execute<{ u: string }>(sql`select app.utilisateur()::text as u`)).rows[0]!.u;
          }),
        journal: () => {
          if (casser) throw new Error("journal impossible");
          return { action: nom.replace(".", "_") };
        },
      });
    expect((await admin.v.action(geste("essai.geste", false))).reponse).toEqual({ etat: "ok", donnees: m.admin });
    expect(await traces("essai_geste")).toHaveLength(1);
    expect((await admin.v.action(geste("essai.casse", true))).reponse).toMatchObject({ etat: "erreur" });
    const p = await proprietaire();
    const notes = await p.db.select({ b: t.schoolFollowups.body }).from(t.schoolFollowups).where(eq(t.schoolFollowups.schoolId, m.ecole));
    await p.fermer();
    expect(notes.map((x) => x.b).filter((b) => b?.startsWith("essai."))).toEqual(["essai.geste"]);
  });
});
