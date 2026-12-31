import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { preparer } from "../../scripts/comptes-essai";
import { adresse } from "../../src/server/db/adresses";
import { base, oublierLesEssais } from "./aide/base";
import { prete } from "./aide/prete";
import { entrerEquipe } from "./aide/sessions";

// Camille offre l'offre Pro à un enseignant tout neuf, puis la retire. Rien ne passe par le paiement.

const etroit = { width: 320, height: 700 };
const deborde = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
const photo = async (page: Page, nom: string) => {
  const dossier = process.env.PHOTOS;
  if (!dossier) return;
  mkdirSync(dossier, { recursive: true });
  await page.screenshot({ path: join(dossier, `${nom}.png`), fullPage: true });
};

test("l'administration offre Pro à un enseignant neuf : la fonction Pro s'ouvre, puis se referme au retrait", async ({ browser, baseURL }) => {
  test.slow();
  await oublierLesEssais();
  const violations: string[] = [];
  const ouvrir = async () => {
    const page = await (await browser.newContext({ locale: "fr-CA" })).newPage();
    page.on("console", (m) => /Content Security Policy|hydrat|MISSING_MESSAGE/i.test(m.text()) && violations.push(m.text()));
    page.on("pageerror", (e) => violations.push(e.message));
    return page;
  };
  const { comptes } = await preparer(adresse("DATABASE_URL_DIRECT"), new URL(baseURL!).origin, { neuf: true });
  const neuf = comptes.find((c) => c.profil === "Enseignant neuf")!;
  const id = await base(async (c) => (await c.query<{ id: string }>("select id from users where email = $1", [neuf.courriel])).rows[0]!.id);

  const prof = await ouvrir();
  await prof.goto(neuf.lien);
  await prof.getByRole("button").first().click();
  await prof.waitForURL(/\/enseignant/);
  await prof.goto("/enseignant/abonnement");
  await expect(prof.getByRole("heading", { level: 1, name: "Vous avez l'offre gratuite" })).toBeVisible();
  await expect(prof.getByText("Jeux créés avec l'IA : 0 sur 5")).toBeVisible();
  const creerClasse = async (nom: string) => {
    await prof.goto("/enseignant/classes/nouvelle");
    await prete(prof);
    await prof.getByLabel("Nom de la classe").fill(nom);
    await prof.getByRole("button", { name: "4e", exact: true }).click();
    await prof.getByRole("button", { name: "Créer la classe" }).click();
  };
  await creerClasse("Première");
  await prof.waitForURL((u) => !u.pathname.endsWith("/nouvelle"));
  await creerClasse("Deuxième");
  await expect(prof.getByText("L'offre gratuite permet une classe.")).toBeVisible();

  // Au clavier, sur un petit écran.
  const camille = await ouvrir();
  // Une Camille à elle : l'autre garde l'application d'authentification dont les autres parcours se servent au même moment.
  const courriel = `camille.${Date.now()}@exemple.ca`;
  await base(async (c) => {
    await c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Camille Essai', $1, true, '{}')", [courriel]);
    await c.query("insert into staff_roles (id, user_id, role) select gen_random_uuid(), id, 'administration' from users where email = $1", [courriel]);
  });
  await entrerEquipe(camille, courriel);
  await camille.setViewportSize(etroit);
  await camille.goto(`/admin/utilisateurs/${id}`);
  await prete(camille);
  await expect(camille.getByText("Gratuit", { exact: true })).toBeVisible();
  await camille.getByRole("button", { name: "Offrir un abonnement" }).press("Enter");
  await expect(camille.getByLabel("Offre")).toBeFocused();
  await camille.getByRole("button", { name: "Offrir", exact: true }).press("Enter");
  await expect(camille.getByText("Écrivez un motif de trois lettres ou plus.")).toBeVisible();
  await camille.getByLabel("Durée").selectOption("3 mois");
  await camille.getByLabel("Motif").fill("Essai avec une école pilote");
  await photo(camille, "admfiche-offrir-320");
  await deborde(camille);
  await camille.getByRole("button", { name: "Offrir", exact: true }).press("Enter");
  await expect(camille.getByText(/^Offert jusqu'au/)).toBeVisible();
  await expect(camille.getByRole("button", { name: "Offrir un abonnement" })).toHaveCount(0);
  await photo(camille, "admfiche-offert-320");
  await deborde(camille);

  await prof.goto("/enseignant/abonnement");
  await expect(prof.getByRole("heading", { level: 1, name: "Votre offre Pro est offerte" })).toBeVisible();
  await expect(prof.getByText(/^Offert par Architect jusqu'au/)).toBeVisible();
  await expect(prof.getByText("Jeux créés avec l'IA : 0 sur 60")).toBeVisible();
  expect(await prof.locator("main").innerText()).not.toMatch(/\$|pilote/);
  await photo(prof, "prfabonnement-offert");
  await prof.setViewportSize(etroit);
  await deborde(prof);
  await prof.goto("/enseignant/compte");
  await expect(prof.getByText(/^Pro, offert par Architect jusqu'au/)).toBeVisible();
  await creerClasse("Deuxième");
  await prof.waitForURL((u) => !u.pathname.endsWith("/nouvelle"));

  await camille.getByRole("button", { name: "Retirer Enseignant Pro" }).press("Enter");
  await camille.getByLabel("Motif").fill("Fin de l'essai");
  await camille.getByRole("button", { name: "Retirer Enseignant Pro" }).press("Enter");
  await expect(camille.getByText("Gratuit", { exact: true })).toBeVisible();
  await prof.goto("/enseignant/abonnement");
  await expect(prof.getByRole("heading", { level: 1, name: "Vous avez l'offre gratuite" })).toBeVisible();
  // Rien de perdu : les deux classes restent.
  expect(await base(async (c) => (await c.query("select 1 from class_teachers where user_id = $1", [id])).rowCount)).toBe(2);
  expect(await base(async (c) => (await c.query("select 1 from billing_customers where user_id = $1", [id])).rowCount)).toBe(0);
  expect(violations).toEqual([]);
});

test("un parent qui a reçu l'offre Famille le lit simplement, sans prix ni bouton de carte", async ({ page, baseURL }) => {
  await oublierLesEssais();
  const { comptes } = await preparer(adresse("DATABASE_URL_DIRECT"), new URL(baseURL!).origin, { neuf: true });
  const neuf = comptes.find((c) => c.profil === "Famille neuve")!;
  await base((c) =>
    c.query("insert into offered_plans (id, user_id, plan, starts_on, ends_on, reason, offered_by) select gen_random_uuid(), id, 'famille', current_date - 1, current_date + 40, 'Essai avec une école pilote', (select id from users where email = 'camille.tremblay@exemple.ca') from users where email = $1", [neuf.courriel]),
  );
  await page.goto(neuf.lien);
  await page.getByRole("button").first().click();
  await page.waitForURL((u) => !u.pathname.startsWith("/connexion"));
  await page.setViewportSize(etroit);
  await page.goto("/famille/abonnement");
  await expect(page.getByText(/^Offert par Architect jusqu'au/)).toBeVisible();
  expect(await page.locator("main").innerText()).not.toMatch(/\$|pilote|carte/i);
  await deborde(page);
  await photo(page, "abogestion-offert-320");
});
