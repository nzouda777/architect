import { expect, test, type Page } from "@playwright/test";
import { base } from "./aide/base";
import { prete } from "./aide/prete";
import { session } from "./aide/sessions";

// Parcours d'administration de docs/flows.md : la vue d'ensemble, les listes, une fiche, puis le journal.

test.use({ storageState: session("admin") });
const erreurs: string[] = [];
test.beforeEach(({ page }) => {
  erreurs.length = 0;
  page.on("console", (m) => /Content Security Policy|hydrat/i.test(m.text()) && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
});
test.afterEach(() => expect(erreurs).toEqual([]));
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

test("chercher partout, suspendre un compte avec son motif, le rétablir, et tout retrouver au journal", async ({ page }) => {
  const nom = `Essai ${Date.now().toString(36)}`;
  const courriel = `${nom.replace(" ", ".").toLowerCase()}@exemple.ca`;
  await base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), $1, $2, true, '{famille}')", [nom, courriel]));
  await page.goto("/admin");
  await titre(page, /^Bonjour Camille/);
  await prete(page);
  await page.getByLabel("Filtrer").fill(courriel);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "1 résultat" })).toBeVisible();
  // Un courriel cherché ne va jamais dans l'adresse.
  expect(page.url()).not.toContain("essai");
  await page.getByRole("link", { name: new RegExp(nom) }).click();
  await titre(page, nom);

  for (const [geste, dit, etat] of [["Suspendre le compte", "Ce compte est suspendu.", "suspendu"], ["Rétablir le compte", "Rétablir", "actif"]] as const) {
    await page.getByRole("button", { name: geste }).click();
    await page.getByLabel("Motif, inscrit au journal").fill(`Motif de l'essai ${nom}`);
    await page.getByRole("button", { name: geste }).click();
    await expect.poll(async () => (await base(async (c) => (await c.query("select status from users where email = $1", [courriel])).rows[0])).status).toBe(etat);
    if (etat === "suspendu") await expect(page.getByText(dit)).toBeVisible();
  }
  await page.goto("/admin/journal");
  await prete(page);
  await page.getByLabel("Filtrer").fill(nom);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("cell", { name: "Compte rétabli" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Compte suspendu" })).toBeVisible();
});

test("chaque liste s'ouvre, mène à ses fiches, et tient à 320 px", async ({ page }) => {
  for (const [chemin, h1, fiche] of [["utilisateurs", "Utilisateurs", true], ["ecoles", "Écoles", true], ["paiements", "Abonnements et paiements", true], ["journal", "Sécurité et journal", false]] as const) {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`/admin/${chemin}`);
    await titre(page, h1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), chemin).toBeLessThanOrEqual(320);
    if (!fiche) continue;
    await page.getByRole("row").nth(1).getByRole("link").first().click();
    await page.waitForURL(new RegExp(`/admin/${chemin}/[0-9a-f-]{36}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});
