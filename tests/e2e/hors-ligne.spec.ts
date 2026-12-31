import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import type { Paquet, PartieGardee } from "@/jeux/hors/paquet";
import type { Source } from "@/jeux/moteur";
import { quiz } from "@/jeux/quiz/regles";
import { base, oublierLesEssais } from "./aide/base";
import { auClavier, etroit, petiteClasse, tactile, tientDansLEcran, veilleur } from "./aide/enfants";
import { prete } from "./aide/prete";

// Jouer sans réseau, puis envoyer. Le réseau du navigateur est vraiment coupé : aucune demande ne sort, pas même celles du service worker.
test.describe.configure({ mode: "serial" });
test.use({ serviceWorkers: "allow" });
const k = petiteClasse("hors");
const v = veilleur();
const defis = [randomUUID(), randomUUID(), randomUUID()];
const q = (s: string, x: unknown[] = []) => base((c) => c.query(s, x));
test.beforeAll(async () => {
  await k.creer();
  // Trois devoirs sur le même jeu d'Architect, sans date.
  for (const [i, id] of defis.entries()) {
    await q("insert into assignments (id, class_id, created_by, title, game_id, status, opens_at) select $1, $2, $3, $4, id, 'ouvert', now() - interval '1 day' from games where owner_id is null and template_slug = 'quiz' order by created_at limit 1", [id, k.id.classe, k.id.prof, `Devoir ${i}`]);
    await q("insert into assignment_targets (assignment_id, class_id, student_id) select $1, $2, unnest($3::uuid[])", [id, k.id.classe, [k.id.milo, k.id.lina]]);
  }
});
test.afterAll(async () => {
  await q("delete from assignments where id = any($1)", [defis]);
  await k.effacer();
});
test.beforeEach(oublierLesEssais);
test.afterEach(v.finir);

const parties = async (qui: "milo" | "lina") => (await q("select status, offline, points, check_status, context from attempts where student_id = $1 order by created_at", [k.id[qui]])).rows as { status: string; offline: boolean; points: number; check_status: string; context: string }[];
/** Ce que garde l'appareil. */
const magasin = (p: Page) =>
  p.evaluate(async () => {
    const noms = (await indexedDB.databases()).map((x) => x.name);
    const lire = <T,>(ou: string) =>
      new Promise<T[]>((oui, non) => {
        const d = indexedDB.open("architect-hors-ligne");
        d.onerror = () => non(d.error);
        d.onsuccess = () => {
          const r = d.result.transaction(ou).objectStore(ou).getAll();
          r.onsuccess = () => (d.result.close(), oui(r.result as T[]));
        };
      });
    const plein = noms.includes("architect-hors-ligne");
    return {
      paquet: plein ? ((await lire<unknown>("paquet"))[0] ?? null) : null,
      parties: plein ? await lire<unknown>("parties") : [],
      caches: await caches.keys(),
      workers: (await navigator.serviceWorker.getRegistrations()).length,
      local: Object.keys(localStorage).filter((x) => x.includes("hors")),
    };
  }) as Promise<{ paquet: Paquet | null; parties: PartieGardee[]; caches: string[]; workers: number; local: string[] }>;

async function garder(p: Page) {
  await p.goto("/eleve/hors-ligne");
  await prete(p);
  const b = p.getByRole("button", { name: /^Garder / });
  await expect(b).toBeEnabled();
  await b.click();
  await expect(p.getByText("C'est prêt. Sans connexion, ouvre Architect comme d'habitude.")).toBeVisible({ timeout: 40_000 });
}
/** Répond à `combien` questions, ou à toutes. Les réponses se relisent dans l'appareil. */
async function repondre(p: Page, combien = Infinity, clavier = false) {
  const m = await magasin(p);
  for (let i = 0; i < combien; i++) {
    const question = (await p.locator("main div[data-lire]").first().innerText()).replace(/\u00a0/g, " ");
    const j = m.paquet!.jeux.filter((x) => x.modele === "quiz").map((x) => quiz.lire(x.source as Source, x.partie)!).flatMap((x) => x.questions).find((x) => x.texte.replace(/\u00a0/g, " ") === question)!;
    if (clavier) await auClavier(p, j.reponse);
    else await p.getByRole("button", { name: j.reponse, exact: true }).tap();
    const suite = p.getByRole("button", { name: "Continuer" });
    await expect(suite.or(p.getByText(/Ta maison gagne/)).first()).toBeVisible();
    if (!(await suite.isVisible())) return;
    if (clavier) await auClavier(p, "Continuer");
    else await suite.tap();
    if (await p.getByText(/Ta maison gagne/).isVisible()) return;
  }
}
const premierDefi = (p: Page) => p.getByRole("button", { name: /^Jouer : / }).first();

test("garder, couper, jouer, fermer, reprendre, puis tout envoyer une seule fois", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await k.entrer(page, "milo");
  const p = await v.ouvrir(browser, k.etats.milo, tactile);
  await p.goto("/eleve/reglages");
  await prete(p);
  await p.getByRole("link", { name: "Jouer sans Internet" }).tap();
  await expect(p.getByRole("heading", { level: 1, name: "Jouer sans Internet" })).toBeVisible();
  await tientDansLEcran(p);
  await garder(p);
  // La page gardée ne nomme personne.
  expect(await p.evaluate(async () => (await (await caches.open("architect-hors-ligne")).match("/hors-ligne"))!.text())).not.toMatch(/Milo/);

  await p.context().setOffline(true);
  await expect(p.evaluate(() => fetch("/statut").then(() => "passe"))).rejects.toThrow();
  await p.goto("/eleve");
  await expect(p).toHaveURL(/\/hors-ligne$/);
  await expect(p.getByRole("heading", { level: 1, name: "Tu joues sans Internet" })).toBeVisible();
  await p.getByRole("button", { name: "Oui, c'est moi" }).tap();
  await tientDansLEcran(p);
  await premierDefi(p).tap();
  await p.getByRole("button", { name: "Commencer", exact: true }).tap();
  await expect(p.locator("main button").first()).toBeVisible();
  await repondre(p, 1);
  const avant = (await magasin(p)).parties;
  expect(avant.map((x) => [x.gestes.length, x.finie])).toEqual([[1, false]]);
  // La tablette s'éteint, toujours sans réseau.
  await p.reload();
  await p.getByRole("button", { name: "Oui, c'est moi" }).tap();
  await premierDefi(p).tap();
  await p.getByRole("button", { name: "Reprendre", exact: true }).tap();
  await expect(p.getByText("10 points")).toBeVisible();
  await tientDansLEcran(p);
  await repondre(p);
  await expect(p.getByText(/Ta maison gagne/)).toBeVisible();
  await expect(p.getByRole("button", { name: "Rejouer" })).toHaveCount(0);
  await p.locator("main").getByRole("link", { name: "Mes jeux gardés" }).tap();
  await expect(p.getByText("Joué. Tes points attendent Internet.")).toBeVisible();
  expect(await parties("milo")).toEqual([]);

  // Le réseau revient : l'envoi part tout seul.
  await p.context().setOffline(false);
  await expect(p.getByText(/^Ta partie est arrivée\. Ta maison gagne \d+ briques\.$/)).toBeVisible({ timeout: 20_000 });
  await expect(p).toHaveURL(/\/eleve\/hors-ligne$/);
  const [une, ...autres] = await parties("milo");
  expect(autres).toEqual([]);
  expect(une).toMatchObject({ status: "terminee", offline: true, context: "classe" });
  expect(une!.points).toBeGreaterThan(0);
  expect((await magasin(p)).parties).toEqual([]);
  await p.reload();
  await prete(p);
  expect(await parties("milo")).toHaveLength(1);
  await p.context().storageState({ path: k.etats.milo });
  await p.context().close();
});

test("les quatre jeux du jour s'ouvrent sans réseau, au clavier, à 320 px", async ({ browser }) => {
  test.setTimeout(120_000);
  const p = await v.ouvrir(browser, k.etats.milo, etroit);
  await garder(p);
  await p.context().setOffline(true);
  await p.goto("/eleve/maison");
  await auClavier(p, "Oui, c'est moi");
  await tientDansLEcran(p);
  const libres = (await magasin(p)).paquet!.jeux.filter((j) => !j.defi);
  expect(libres).toHaveLength(4);
  for (const j of libres) {
    await auClavier(p, `Jouer : ${j.titre}`);
    await auClavier(p, "Commencer");
    // L'accueil a aussi des boutons : on attend que le jeu l'ait remplacé, et qu'il ait posé le focus.
    await expect(p.getByRole("button", { name: "Commencer", exact: true })).toHaveCount(0);
    await expect(p.locator("main button, main input").first(), j.modele).toBeVisible();
    await expect(p.getByRole("heading", { level: 1 })).toBeFocused();
    await expect(p.locator("[role=alert]:not(#__next-route-announcer__)"), j.modele).toHaveCount(0);
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), j.modele).toBe(true);
    await p.locator("header").getByRole("link", { name: "Mes jeux gardés" }).focus();
    await p.keyboard.press("Enter");
    await expect(p.getByRole("heading", { level: 1, name: "Tu joues sans Internet" })).toBeVisible();
  }
  await p.context().close();
});

test("appareil partagé : le travail de Milo attend Milo, et la déconnexion ne laisse rien", async ({ browser }) => {
  test.setTimeout(150_000);
  const p = await v.ouvrir(browser, k.etats.milo);
  await garder(p);
  await p.context().setOffline(true);
  await p.goto("/eleve");
  await auClavier(p, "Oui, c'est moi");
  await premierDefi(p).click();
  await auClavier(p, "Commencer");
  await expect(p.locator("main button").first()).toBeVisible();
  await repondre(p, Infinity, true);
  await expect(p.getByText(/Ta maison gagne/)).toBeVisible();
  // La session de Milo se périme sans déconnexion, puis Lina prend la tablette.
  await p.context().clearCookies();
  await p.context().setOffline(false);
  const l = v.surveiller(await p.context().newPage());
  await p.close();
  await k.entrer(l, "lina");
  await l.goto("/eleve/profil");
  await prete(l);
  await expect.poll(async () => (await magasin(l)).paquet, { timeout: 15_000 }).toBeNull();
  const reste = await magasin(l);
  expect(reste.parties).toHaveLength(1);
  expect(JSON.stringify(reste)).not.toMatch(/Milo/);
  expect(await parties("lina")).toEqual([]);
  expect(await parties("milo")).toHaveLength(1);

  // Lina garde ses jeux, puis se déconnecte : les siens partent, la partie de Milo l'attend toujours.
  await garder(l);
  await l.goto("/eleve/reglages");
  await prete(l);
  await l.getByRole("button", { name: "Me déconnecter" }).click();
  await l.waitForURL(/\/(classe|profils)/);
  expect(await magasin(l)).toMatchObject({ paquet: null, caches: [], workers: 0 });
  expect(await parties("lina")).toEqual([]);

  // Milo revient : sa partie part, sous son nom.
  await k.entrer(l, "milo");
  await l.goto("/eleve/profil");
  await expect.poll(async () => (await parties("milo")).length, { timeout: 20_000 }).toBe(2);
  // Il garde de nouveaux jeux et se déconnecte : plus rien du tout.
  await garder(l);
  await l.goto("/eleve/reglages");
  await prete(l);
  await l.getByRole("button", { name: "Me déconnecter" }).click();
  await l.waitForURL(/\/(classe|profils)/);
  expect(await magasin(l)).toEqual({ paquet: null, parties: [], caches: [], workers: 0, local: [] });
  await l.context().setOffline(true);
  await expect(l.goto("/eleve")).rejects.toThrow();
  await l.context().close();
});
