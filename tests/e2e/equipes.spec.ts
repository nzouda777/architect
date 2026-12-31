import { expect, test, type Page } from "@playwright/test";
import { base, oublierLesEssais } from "./aide/base";
import { auClavier, etroit, petiteClasse, tactile, tientDansLEcran, veilleur } from "./aide/enfants";
import { prete } from "./aide/prete";
import { entrerParCourriel } from "./aide/sessions";

// Jouer en équipe (parcours 24) : l'enseignante forme l'équipe, deux élèves se retrouvent et mènent l'enquête en même temps.
test.describe.configure({ mode: "serial" });
const k = petiteClasse("equipes");
const v = veilleur();
test.beforeAll(k.creer);
test.afterAll(k.effacer);
test.beforeEach(oublierLesEssais);
test.afterEach(v.finir);

const bouton = (p: Page, name: string | RegExp) => p.getByRole("button", { name });
const solution = () => base(async (c) => (await c.query<{ r: string }>("select i.answer #>> '{}' as r from game_items i join game_versions v on v.id = i.game_version_id join teams e on e.game_id = v.game_id where e.class_id = $1 limit 1", [k.id.classe])).rows[0]!.r);

test("l'enseignante forme les équipes au hasard, puis à la main", async ({ page }) => {
  v.surveiller(page);
  await entrerParCourriel(page, k.courriels.prof);
  await page.goto(`/enseignant/classes/${k.id.classe}`);
  await prete(page);
  await bouton(page, "Ajouter").last().click();
  await page.getByRole("link", { name: "Des équipes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Équipes de 4e J" })).toBeVisible();
  await bouton(page, "Former les équipes au hasard").click();
  await expect(page.getByLabel("Milo Z.")).toHaveValue("1");
  await page.getByLabel("Lina B.").selectOption("0");
  await bouton(page, "Enregistrer les équipes").click();
  await expect(page.getByText("Chaque équipe compte de 2 à 4 élèves.")).toBeVisible();
  await page.getByLabel("Lina B.").selectOption("1");
  await bouton(page, "Enregistrer les équipes").click();
  await expect(page.getByText("C'est enregistré. L'équipe est dans « Mes classes » de vos élèves.")).toBeVisible();
  await page.setViewportSize(etroit.viewport);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("deux élèves en même temps, l'un au doigt, l'autre au clavier", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await k.entrer(page, "milo");
  await k.entrer(await (await browser.newContext()).newPage(), "lina");
  const milo = await v.ouvrir(browser, k.etats.milo, tactile);
  const lina = await v.ouvrir(browser, k.etats.lina);
  await milo.goto("/eleve/classes");
  await prete(milo);
  await milo.locator("main").getByRole("link", { name: /équipe/i }).tap();
  await expect(milo.getByText("Tes camarades ne sont pas encore là.")).toBeVisible();
  await tientDansLEcran(milo);
  // « En équipe », depuis l'accueil du jeu.
  await lina.goto("/eleve/jeux/musee-des-enigmes");
  await prete(lina);
  await auClavier(lina, "En équipe");
  await auClavier(lina, "Retrouver mon équipe", "link");
  await expect(milo.getByRole("listitem").filter({ hasText: "Lina" })).toContainText("Déjà là", { timeout: 15_000 });
  await auClavier(lina, "J'ai une idée");
  await expect(milo.getByRole("log")).toContainText("Lina : J'ai une idée", { timeout: 15_000 });
  await expect(milo.getByRole("textbox")).toHaveCount(0);

  for (const p of [milo, lina]) await p.getByRole("link", { name: "Commencer l'enquête" }).click();
  await milo.getByRole("button", { name: "Commencer", exact: true }).tap();
  await auClavier(lina, "Commencer");
  // Chacun ses indices : ceux de l'autre attendent qu'il les ouvre.
  await expect(bouton(milo, /Lina ne l'a pas encore ouvert/).first()).toHaveAttribute("aria-disabled", "true", { timeout: 15_000 });
  await tientDansLEcran(milo);
  const ouvrirLesMiens = async (p: Page, toucher: () => Promise<void>) => {
    const miens = bouton(p, /Ouvrir mon indice/);
    for (let n = await miens.count(); n > 0; n--) {
      await toucher();
      await expect(miens).toHaveCount(n - 1);
    }
  };
  await expect(bouton(milo, /Ouvrir mon indice/).first()).toBeVisible();
  await expect(bouton(lina, /Ouvrir mon indice/).first()).toBeVisible();
  await Promise.all([ouvrirLesMiens(milo, () => bouton(milo, /Ouvrir mon indice/).first().tap()), ouvrirLesMiens(lina, () => auClavier(lina, /Ouvrir mon indice/))]);
  for (const p of [milo, lina]) {
    await expect(bouton(p, /ne l'a pas encore ouvert/)).toHaveCount(0, { timeout: 15_000 });
    const reste = bouton(p, /Ouvrir son indice/);
    for (let n = await reste.count(); n > 0; n--) {
      await reste.first().click();
      await expect(reste).toHaveCount(n - 1);
    }
  }
  const s = await solution();
  // Lina ferme sa tablette sans finir. Milo termine quand même.
  await lina.context().close();
  const suspects = await milo.locator("main button[aria-pressed]").all();
  for (const x of suspects) if (!(await x.getAttribute("aria-label"))!.startsWith(s)) await x.tap();
  await bouton(milo, `Accuser ${s}`).tap();
  await expect(milo.getByText(/Ta maison gagne [68] briques/)).toBeVisible();
  await expect(milo.getByRole("link", { name: "Retrouver mon équipe" }).last()).toBeVisible();
  await milo.context().close();
});

test("320 px, et une adresse d'une autre équipe ne s'ouvre pas", async ({ browser }) => {
  const p = await v.ouvrir(browser, k.etats.milo, etroit);
  const [e] = await base(async (c) => (await c.query<{ id: string }>("select id from teams where class_id = $1", [k.id.classe])).rows);
  await p.goto(`/eleve/equipes/${e!.id}`);
  await prete(p);
  await tientDansLEcran(p);
  const [autre] = await base(async (c) => (await c.query<{ id: string }>("select id from teams where class_id <> $1 limit 1", [k.id.classe])).rows);
  await p.goto(`/eleve/equipes/${autre!.id}`);
  await expect(p.getByRole("link", { name: "Commencer l'enquête" })).toHaveCount(0);
  await p.context().close();
});
