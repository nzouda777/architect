import { test as preparer } from "@playwright/test";
import { entrerEleve, entrerEquipe, entrerParCourriel, PERSONNES, session, sessionInvisible } from "./aide/sessions";

// L'une après l'autre : elles partagent les compteurs d'essais.
preparer.describe.configure({ mode: "serial" });
for (const p of ["enseignant", "famille", "ecole"] as const) {
  preparer(`session : ${p}`, async ({ page }) => {
    await entrerParCourriel(page, PERSONNES[p], p);
    await page.waitForURL(`**/${p}`);
    await sessionInvisible(page);
    await page.context().storageState({ path: session(p) });
  });
}
preparer("session : admin", async ({ page }) => {
  await entrerEquipe(page, PERSONNES.admin);
  await page.context().storageState({ path: session("admin") });
});
preparer("session : eleve", async ({ page }) => {
  await entrerEleve(page, "Naomi", "K.");
  await sessionInvisible(page);
  await page.context().storageState({ path: session("eleve") });
});
