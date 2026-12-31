import { expect, test } from "@playwright/test";
import { base, oublierLesEssais } from "./aide/base";
import { auClavier, etroit, petiteClasse, tactile, tientDansLEcran, veilleur } from "./aide/enfants";
import { prete } from "./aide/prete";

// La maison : prendre un décor avec ses briques, le poser, le retirer.
test.describe.configure({ mode: "serial" });
const k = petiteClasse("maison");
const v = veilleur();
test.beforeAll(async () => {
  await k.creer();
  await base((c) => c.query("insert into brick_ledger (student_id, delta, reason) values ($1, 45, 'depart')", [k.id.milo]));
});
test.afterAll(k.effacer);
test.beforeEach(oublierLesEssais);
test.afterEach(v.finir);

test("au doigt sur 390 px : demander, prendre, retirer, et retrouver sa maison", async ({ page, browser }) => {
  await k.entrer(page, "milo");
  const p = await v.ouvrir(browser, k.etats.milo, tactile);
  await p.goto("/eleve/maison");
  await prete(p);
  await tientDansLEcran(p);
  await expect(p.getByText("45 briques", { exact: true })).toBeVisible();
  // Trop cher : on le dit doucement, sans bouton d'achat.
  await p.getByRole("button", { name: /^Une serre/ }).tap();
  await expect(p.getByText("Il te faut encore 15 briques. Le décor t'attend, rien ne presse.")).toBeVisible();
  await expect(p.getByRole("button", { name: "Oui, je prends" })).toHaveCount(0);
  // Un doigt qui passe ne dépense rien : il faut dire oui.
  await p.getByRole("button", { name: /^Un chat/ }).tap();
  await expect(p.getByText("Un chat coûte 30 briques. Ce décor te plaît ?")).toBeVisible();
  await p.getByRole("button", { name: "Pas maintenant" }).tap();
  await expect(p.getByText("45 briques", { exact: true })).toBeVisible();
  await p.getByRole("button", { name: /^Un chat/ }).tap();
  await p.getByRole("button", { name: "Oui, je prends" }).tap();
  await expect(p.getByText("15 briques", { exact: true }).first()).toBeVisible();
  await expect(p.getByRole("button", { name: "Un chat À toi", pressed: true })).toBeVisible();
  await p.getByRole("button", { name: /^Un chat/ }).tap();
  await expect(p.getByRole("button", { name: "Un chat À toi", pressed: false })).toBeEnabled();
  await p.reload();
  await expect(p.getByRole("button", { name: "Un chat À toi", pressed: false })).toBeVisible();
  await p.context().close();
});

test("au clavier seulement, puis à 320 px", async ({ browser }) => {
  const p = await v.ouvrir(browser, k.etats.milo);
  await p.goto("/eleve/maison");
  await prete(p);
  await auClavier(p, /^Un drapeau/);
  await auClavier(p, "Oui, je prends");
  await expect(p.getByRole("button", { name: "Un drapeau À toi", pressed: true })).toBeEnabled();
  await p.setViewportSize(etroit.viewport);
  await p.getByRole("button", { name: /^Un érable/ }).click();
  await tientDansLEcran(p);
  await p.context().close();
});
