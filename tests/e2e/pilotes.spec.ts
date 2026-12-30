import { expect, test, type Page } from "@playwright/test";

// Ce que les photos de fidélité ne montrent pas : les écrans pilotes répondent, sans erreur dans la console.
const erreurs: string[] = [];
test.beforeEach(({ page }) => {
  erreurs.length = 0;
  page.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
});
test.afterEach(() => expect(erreurs).toEqual([]));

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

test("l'accueil compare, calcule et montre les prix à l'année", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  await bouton(page, "Avec Architect").click();
  await expect(page.getByText("Mercredi, encore")).toBeVisible();
  await bouton(page, /^Aidez au bon moment/).click();
  await expect(page.getByText("4e A, après la partie")).toBeVisible();
  await expect(page.getByText("7 h", { exact: true })).toBeVisible();
  await page.getByLabel(/^Jeux ou fiches/).fill("1");
  await expect(page.getByText("2 h 20", { exact: true })).toBeVisible();
  await bouton(page, "Par an, 2 mois offerts").click();
  await expect(page.getByText("7,49 $")).toBeVisible();
  await expect(page.getByText("5,83 $")).toBeVisible();
  await bouton(page, "Et si l’IA se trompe ?").click();
  await expect(page.getByText(/^Cela arrive/)).toBeVisible();
});

test("la carte de l'accueil se joue du début à la fin", async ({ page }) => {
  await page.goto("/");
  const jeu = page.locator("[data-apercu]").nth(1);
  await jeu.getByRole("button", { name: /^Marché du tri/ }).click();
  await jeu.getByRole("button", { name: /^Légumes/ }).click();
  await expect(jeu.getByText("Pomme ne va pas ici. Essaie un autre étal.")).toBeVisible();
  for (const etal of ["Fruits", "Céréales", "Légumes", "Fruits", "Céréales", "Légumes", "Fruits", "Céréales"]) {
    await jeu.getByRole("button", { name: new RegExp(`^${etal}`) }).click();
  }
  await expect(jeu.getByText("Tu as marqué 75 points sur 80.")).toBeVisible();
  await jeu.getByRole("button", { name: "Choisir une autre île" }).click();
  await expect(jeu.getByText("355 briques")).toBeVisible();
});

test("la connexion s'adapte au profil et n'a aucun courriel rempli", async ({ page }) => {
  await page.goto("/connexion");
  await expect(page).toHaveTitle("Connexion | Architect");
  await expect(page.getByLabel("Votre courriel")).toHaveValue("");
  await bouton(page, /^Élève/).click();
  await expect(page.getByRole("link", { name: "Entrer mon code de classe" })).toHaveAttribute("href", "/classe");
  await bouton(page, /^Parent/).click();
  // Sans leurs clés, Google et Microsoft sont cachés : le lien par courriel reste.
  await expect(bouton(page, "Google")).toHaveCount(0);
  await expect(bouton(page, "Recevoir mon lien de connexion")).toBeVisible();
});
