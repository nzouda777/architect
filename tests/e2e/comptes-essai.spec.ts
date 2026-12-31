// Le script `pnpm comptes:essai` : chaque lien affiché ouvre le bon espace, une seule fois.
import { expect, test } from "@playwright/test";
import { preparer } from "../../scripts/comptes-essai";
import { adresse } from "../../src/server/db/adresses";
import { oublierLesEssais } from "./aide/base";

const ARRIVEES: Record<string, RegExp> = { Enseignant: /^\/enseignant/, Famille: /^\/famille/, École: /^\/ecole/, Admin: /^\/admin\/verification/, "Enseignant neuf": /^\/enseignant/, "Famille neuve": /^\/famille|^\/inscription\/parent|^\/accord/ };

test("comptes d'essai : chaque lien ouvre le bon espace, une seule fois", async ({ browser, baseURL }) => {
  test.slow();
  const { comptes } = await preparer(adresse("DATABASE_URL_DIRECT"), new URL(baseURL!).origin, { neuf: true });
  expect(comptes.map((c) => c.profil)).toEqual(Object.keys(ARRIVEES));
  for (const c of comptes) {
    await oublierLesEssais();
    const contexte = await browser.newContext({ locale: "fr-CA" });
    const page = await contexte.newPage();
    await page.goto(c.lien);
    // Le lien n'a pas été demandé par ce navigateur : l'application fait confirmer.
    await page.getByRole("button").first().click();
    await page.waitForURL((u) => ARRIVEES[c.profil]!.test(u.pathname));
    await expect(page.getByRole("heading", { level: 1 }).first(), c.profil).toBeVisible();
    console.log(`${c.profil} : ${new URL(page.url()).pathname}, ${await page.getByRole("heading", { level: 1 }).first().textContent()}`);
    await contexte.close();
  }
  const page = await browser.newPage();
  await page.goto(comptes[0]!.lien);
  await expect(page).toHaveURL(/lien-expire/);
});
