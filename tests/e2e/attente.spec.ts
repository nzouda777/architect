// Après un appui, le site montre qu'il travaille : barre en haut, roue dans le bouton, lien pâli. Rien au repos.
import { expect, test, type Page } from "@playwright/test";

const barre = (p: Page) => p.locator("[data-barre-attente]");

/** Retient les demandes de Next (pages et actions) jusqu'à `lacher()` : pas de durée fixe, donc pas de test fragile. */
async function retenir(page: Page) {
  let ouvrir = () => {};
  const porte = new Promise<void>((r) => (ouvrir = r));
  await page.route("**/*", async (route) => {
    const e = route.request().headers();
    if (e.rsc || e["next-action"]) await porte;
    await route.continue().catch(() => {});
  });
  return () => ouvrir();
}

for (const largeur of [1280, 320]) {
  test(`un bouton qui mène à une page montre une roue, à ${largeur} px`, async ({ page }) => {
    await page.setViewportSize({ width: largeur, height: 800 });
    await page.goto("/connexion");
    await page.waitForLoadState("networkidle");
    await expect(barre(page)).toBeHidden();
    await page.getByText("Avec un code ou une carte").click();
    const lien = page.getByRole("link", { name: "Entrer mon code de classe" });
    const avant = await lien.boundingBox();
    const lacher = await retenir(page);
    await lien.click();
    await expect(barre(page)).toBeVisible();
    expect(await lien.evaluate((e) => [getComputedStyle(e, "::after").animationName !== "none", getComputedStyle(e).opacity])).toEqual([true, "1"]);
    // Rien ne bouge pendant l'attente.
    expect(await lien.boundingBox()).toEqual(avant);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/attente-lien-${largeur}.png` });
    lacher();
    await page.waitForURL("**/classe");
    await expect(barre(page)).toBeHidden();
  });
}

test("un bouton qui envoie montre la roue et la barre, puis tout s'arrête", async ({ page }) => {
  await page.goto("/classe");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Le code de ta classe").fill("FORET-28");
  const lacher = await retenir(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("button", { name: "Un instant…" })).toBeDisabled();
  await expect(barre(page)).toBeVisible();
  lacher();
  await expect(page.getByText("Qui es-tu ?")).toBeVisible();
  await expect(barre(page)).toBeHidden();
});

test("sans animation, l'attente se voit quand même", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/aide");
  await page.waitForLoadState("networkidle");
  const lacher = await retenir(page);
  const lien = page.locator('a[href="/jeux"]:visible').first();
  await lien.click();
  await expect(barre(page)).toBeVisible();
  expect(await barre(page).evaluate((e) => getComputedStyle(e, "::after").animationName)).toBe("none");
  lacher();
  await page.waitForURL("**/jeux");
  await expect(barre(page)).toBeHidden();
});
