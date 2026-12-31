// Le mode entretien, attaqué : personne ne passe, sauf l'équipe, et l'équipe ne peut jamais s'enfermer dehors.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as nuit } from "@/app/api/taches/nuit/route";
import { RECENSEMENT, type Fiche, type PropsPage } from "@/server/acces/cadre";
import { demanderConnexion, inscrire, presenterLien, quitter, verifier } from "@/server/actions/cpt";
import { reglerEntretien } from "@/server/actions/entretien";
import { t } from "@/server/db";
import { oublierEntretien, poserEntretien } from "@/server/securite/drapeaux";
import { oublierEssais } from "@/server/securite/limiter";
import { creerMonde, proprietaire, type Monde } from "./monde";
import { adulteConnecte, codeActuel, demander, eleveConnecte, equipeConnectee } from "./sessions";
import { Visiteur } from "./visiteur";

vi.hoisted(() => (process.env.CRON_SECRET = "cle-inventee-pour-les-essais-0123456789abcdef"));

const APP = join(import.meta.dirname, "../../src/app");
type Page = ((p: PropsPage) => Promise<never>) & { [RECENSEMENT]?: Fiche };
const pages: { fiche: Fiche; page: Page }[] = [];
let m: Monde;
let admin: { v: Visiteur; secret: string };
const lireDb = async <T,>(faire: (db: Awaited<ReturnType<typeof proprietaire>>["db"]) => Promise<T>) => {
  const p = await proprietaire();
  try {
    return await faire(p.db);
  } finally {
    await p.fermer();
  }
};
/** Vieillit la double vérification : la session reste ouverte, la confirmation n'est plus récente. */
const vieillir = (userId: string) => lireDb((db) => db.update(t.sessions).set({ mfaAt: new Date(Date.now() - 11 * 60_000) }).where(eq(t.sessions.userId, userId)));
const enPause = (rendu: unknown) => /SitPanne|ElvPanne/.test(String((rendu as { type?: { name?: string } } | null)?.type?.name));

beforeAll(async () => {
  const p = await proprietaire();
  m = await creerMonde(p);
  await p.fermer();
  for (const f of readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((n) => n.endsWith("page.tsx"))) {
    const page = ((await import(join(APP, f))) as { default: Page }).default;
    const fiche = page[RECENSEMENT];
    if (fiche) pages.push({ fiche, page });
  }
  admin = await equipeConnectee(m.courriel("admin"));
}, 120_000);
afterEach(() => poserEntretien(false));

describe("pendant l'entretien", () => {
  it("seules ces portes restent ouvertes ; toute nouvelle porte ouverte se discute ici", () => {
    const ouvertes = pages.filter((x) => x.fiche.entretien).map((x) => x.fiche.nom).sort();
    expect(ouvertes).toEqual(["cpt.CptBloque", "cpt.CptCode", "cpt.CptConnexion", "cpt.CptEquipe", "cpt.CptExpire", "cpt.CptLien", "cpt.Entrer", "site.SitStatut", "sys.EtatRefus", "sys.EtatSession"]);
  });
  it("chaque page fermée montre la pause, avec ou sans session", async () => {
    const anne = await adulteConnecte(m.courriel("anne"));
    const eleve = (await eleveConnecte(m.ana)).v;
    await poserEntretien(true);
    for (const { fiche, page } of pages) {
      const equipe = fiche.acces.genre === "equipe" || fiche.acces.genre === "verification";
      for (const v of [new Visiteur(), anne, eleve]) {
        const r = await v.page(page, {}, {});
        if (equipe) expect(r.vers, `${fiche.nom} reste derrière son propre contrôle`).toMatch(/^\/(?:connexion|acces-refuse)/);
        else expect(enPause(r.rendu), fiche.nom).toBe(!fiche.entretien);
      }
    }
  }, 120_000);
  it("une action répond « entretien » et n'écrit rien ; une session ouverte ne suffit pas", async () => {
    const v = await adulteConnecte(m.courriel("bruno"));
    await poserEntretien(true);
    const { modifierProfil } = await import("@/server/actions/prof-b");
    expect((await v.action(modifierProfil, { nom: "Nom Changé", courriel: m.courriel("bruno"), langue: "fr-CA" })).reponse).toEqual({ etat: "entretien" });
    expect((await lireDb((db) => db.select({ n: t.users.displayName }).from(t.users).where(eq(t.users.id, m.bruno))))[0]!.n).not.toBe("Nom Changé");
    // On peut toujours partir.
    expect((await v.action(quitter)).vers).toMatch(/^\/connexion/);
  });
  it("une route répond 503 avec l'attente ; une tâche avec sa clé passe", async () => {
    const { GET } = await import("@/app/admin/journal/connexions/export/route");
    const fermee = (await import("@/server/acces/cadre")).definirRoute({ nom: "essai.route", acces: { genre: "connecte" }, entree: (await import("zod")).z.object({}), operation: async () => ({ ok: true }) });
    await poserEntretien(true);
    const r = await new Visiteur().route(fermee);
    expect([r.status, r.headers.get("retry-after")]).toEqual([503, "300"]);
    expect((await admin.v.route(GET as never)).status).toBe(200);
    expect((await new Visiteur().route(nuit, { entetes: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).status).toBe(200);
    expect((await new Visiteur().route(nuit)).status).toBe(401);
  });
  it("un lien ordinaire n'ouvre rien et n'est pas consommé : il marche après", async () => {
    const v = new Visiteur();
    const { jeton } = await demander(v, m.courriel("parentben"), "famille");
    await poserEntretien(true);
    expect((await v.action(presenterLien, { jeton })).reponse).toEqual({ etat: "ok", donnees: { etat: "entretien" } });
    expect(v.pot.has("__Host-session")).toBe(false);
    await poserEntretien(false);
    expect((await v.action(presenterLien, { jeton })).vers).toMatch(/^\//);
  });
  it("aucun compte ne se crée", async () => {
    await poserEntretien(true);
    const courriel = `neuf-${m.marque}@exemple.ca`;
    expect((await new Visiteur().action(inscrire, { nom: "Personne Neuve", courriel, espace: "enseignant" })).reponse).toEqual({ etat: "entretien" });
    expect(await lireDb((db) => db.select().from(t.users).where(eq(t.users.email, courriel)))).toEqual([]);
  });
  it("la demande de lien ne dit pas qui est de l'équipe", async () => {
    await poserEntretien(true);
    const [a, b] = [await new Visiteur().action(demanderConnexion, { courriel: m.courriel("support"), espace: "enseignant" }), await new Visiteur().action(demanderConnexion, { courriel: `inconnu-${m.marque}@exemple.ca`, espace: "enseignant" })];
    expect(a).toEqual(b);
  });
});

describe("l'équipe ne s'enferme pas dehors", () => {
  it("déconnectée pendant l'entretien, elle rentre, puis retire le drapeau", async () => {
    await admin.v.action(reglerEntretien, { actif: true, motif: "Mise à jour" });
    await admin.v.action(quitter);
    const v = new Visiteur();
    const { jeton } = await demander(v, m.courriel("admin"));
    expect((await v.action(presenterLien, { jeton })).vers).toBe("/admin/verification");
    // Avant son code, elle n'ouvre encore rien d'autre.
    const compte = pages.find((x) => x.fiche.nom === "prof.PrfCompte")!;
    expect(enPause((await v.page(compte.page)).rendu)).toBe(true);
    await lireDb((db) => db.delete(t.rateLimits));
    await oublierEssais("double.verification", { compte: m.admin });
    expect((await v.action(verifier, { code: await codeActuel(admin.secret, 1) })).vers).toBe("/admin");
    admin.v = v;
    expect((await v.action(reglerEntretien, { actif: false })).reponse).toMatchObject({ etat: "ok", donnees: { actif: false } });
    const journal = await lireDb((db) => db.select({ a: t.auditLog.action, motif: t.auditLog.reason, apres: t.auditLog.after }).from(t.auditLog).where(eq(t.auditLog.actorId, m.admin)));
    expect(journal).toEqual(expect.arrayContaining([{ a: "entretien_commence", motif: "Mise à jour", apres: { entretien: true } }, { a: "entretien_termine", motif: null, apres: { entretien: false } }]));
  });
  it("une valeur abîmée en base ne ferme rien", async () => {
    await lireDb((db) => db.update(t.platformSettings).set({ value: "oui; drop" }).where(eq(t.platformSettings.key, "entretien")));
    oublierEntretien();
    const connexion = pages.find((x) => x.fiche.nom === "cpt.CptParent")!;
    expect(enPause((await new Visiteur().page(connexion.page)).rendu)).toBe(false);
  });
  it("le geste demande l'administration et un code récent", async () => {
    const support = await equipeConnectee(m.courriel("support"));
    expect((await support.v.action(reglerEntretien, { actif: true })).vers).toBe("/acces-refuse");
    await vieillir(m.admin);
    expect((await admin.v.action(reglerEntretien, { actif: true })).vers).toMatch(/^\/admin\/verification\?confirmer=1/);
    const pose = await lireDb((db) => db.select({ v: t.platformSettings.value }).from(t.platformSettings).where(eq(t.platformSettings.key, "entretien")));
    expect(pose[0]?.v).not.toBe(true);
  });
});
