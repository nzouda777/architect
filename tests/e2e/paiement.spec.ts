import { expect, test, type Locator, type Page } from "@playwright/test";
import { base } from "./aide/base";
import { prete } from "./aide/prete";
import { entrerParCourriel, session } from "./aide/sessions";

// Parcours d'abonnement de docs/flows.md, sur le double local de Stripe : aucun numéro de carte n'existe ici, on choisit la réponse de la banque.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const lien = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
/** Au clavier. `press` n'attend pas qu'un bouton soit actif. */
const valider = async (b: Locator) => {
  await expect(b).toBeEnabled();
  await b.press("Enter");
};
const marque = Date.now().toString(36);
const violations: string[] = [];
const surveiller = (page: Page) => {
  page.on("console", (m) => /Content Security Policy|Hydration|hydrat/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
};
test.beforeEach(({ page }) => {
  violations.length = 0;
  surveiller(page);
});
test.afterEach(() => expect(violations).toEqual([]));

const creer = (courriel: string, nom: string, espace: "famille" | "enseignant") => base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), $2, $1, true, $3)", [courriel, nom, [espace]]));
const abonnements = (courriel: string) => base(async (c) => (await c.query<{ status: string; plan: string; interval: string; cancel_at: Date | null }>("select s.status, s.plan, s.interval, s.cancel_at from subscriptions s join billing_customers b on b.id = s.customer_id join users u on u.id = b.user_id where u.email = $1", [courriel])).rows);
const factures = (courriel: string) => base(async (c) => (await c.query<{ id: string; number: string; total_cents: number; status: string }>("select i.id, i.number, i.total_cents, i.status from invoices i join billing_customers b on b.id = i.customer_id join users u on u.id = b.user_id where u.email = $1 order by i.issued_at, i.number", [courriel])).rows);
const deborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test.describe("une famille s'abonne", () => {
  test.describe.configure({ mode: "serial" });
  const courriel = `payer.${marque}@exemple.ca`;
  const etat = `.sessions/payer-${marque}.json`;
  test.beforeAll(() => creer(courriel, "Iris Roy", "famille"));
  const ouvrir = async (browser: import("@playwright/test").Browser, plus: object = {}) => {
    const page = await (await browser.newContext({ storageState: etat, ...plus })).newPage();
    surveiller(page);
    return page;
  };

  test("offre, taxes de la province, refus, vérification de la banque, merci et reçu", async ({ page }) => {
    test.setTimeout(120_000);
    await entrerParCourriel(page, courriel, "famille");
    // La page « merci » ouverte à la main ne donne rien.
    await page.goto("/famille/abonnement/merci");
    await titre(page, "Vous avez le compte gratuit");
    expect(await abonnements(courriel)).toEqual([]);
    await lien(page, "Voir l'offre Famille").click();
    await page.waitForURL("**/famille/abonnement/offre");
    await page.goto("/famille/abonnement/paiement");
    await titre(page, "Abonnez-vous en une minute");
    await prete(page);
    const accord = page.getByRole("checkbox");
    await expect(accord).not.toBeChecked();
    // Aucun champ de carte n'est à nous.
    expect(await page.locator("input[autocomplete^=cc-], input[name*=card i], input[name*=carte i]").count()).toBe(0);
    await page.getByLabel("Courriel du reçu").fill(courriel);
    await page.getByLabel("Province ou territoire").selectOption("ON");
    await page.getByLabel("Code postal").fill("H2X 1Y4");
    await page.getByLabel("Code postal").blur();
    await expect(page.getByLabel("Code postal")).toHaveAttribute("aria-invalid", "true");
    await page.getByLabel("Code postal").fill("M5V 2T6");
    await expect(page.getByText(/^7,90\s\$$/).first()).toBeVisible();
    await page.getByLabel("Province ou territoire").selectOption("QC");
    await page.getByLabel("Code postal").fill("h2x1y4");
    await page.getByRole("radio", { name: "Elle refuse" }).check();
    await accord.press("Space");
    const payer = bouton(page, /^S.abonner pour 8,04\s\$$/);
    await valider(payer);
    await expect(page.getByRole("alert").filter({ hasText: "Votre banque a refusé la carte" })).toBeFocused();
    expect(await abonnements(courriel)).toEqual([]);
    await page.getByRole("radio", { name: "Elle veut vérifier" }).check();
    await valider(payer);
    const banque = page.getByRole("dialog");
    await expect(banque).toBeVisible();
    await valider(banque.getByRole("button").first());
    await titre(page, "C'est payé, merci !");
    expect(new URL(page.url()).pathname).toBe("/famille/abonnement/merci");
    expect(await abonnements(courriel)).toEqual([expect.objectContaining({ status: "actif", plan: "famille", interval: "mois" })]);
    const [f] = await factures(courriel);
    expect(f).toMatchObject({ total_cents: 804, status: "payee" });
    await lien(page, "Voir le reçu").click();
    await page.waitForURL(`**/recus/${f!.number}`);
    await expect(page.getByText("[RAISON SOCIALE D'ARCHITECT]")).toBeVisible();
    const pdf = await page.request.get(`/recus/${f!.number}/pdf`);
    expect([pdf.status(), pdf.headers()["content-type"], (await pdf.body()).subarray(0, 5).toString()]).toEqual([200, "application/pdf", "%PDF-"]);
    await page.context().storageState({ path: etat });
  });

  test("changer de carte, passer à l'année, sans payer deux fois", async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await ouvrir(browser);
    await page.goto("/famille/abonnement");
    await titre(page, "Votre abonnement est actif");
    await lien(page, "Changer de carte").click();
    await titre(page, "Changer de carte");
    await prete(page);
    await valider(bouton(page, "Enregistrer cette carte"));
    await page.waitForURL("**/famille/abonnement?carte=ok");
    expect(await factures(courriel)).toHaveLength(1);
    await page.goto("/famille/abonnement/changer");
    await titre(page, "Passer au paiement annuel");
    await prete(page);
    await page.getByRole("radio", { name: /par an/ }).or(bouton(page, /par an/)).first().click();
    await bouton(page, /^Passer à l'année pour/).dblclick();
    await titre(page, "Vous êtes passé à l'année");
    expect((await abonnements(courriel))[0]).toMatchObject({ interval: "an", status: "actif" });
    expect(await factures(courriel)).toHaveLength(2);
  });

  test("arrêter en deux clics, reprendre, puis demander un remboursement", async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await ouvrir(browser);
    await page.goto("/famille/abonnement");
    await lien(page, /^Arrêter/).click();
    await titre(page, "Arrêter l'offre Famille ?");
    await prete(page);
    await valider(bouton(page, "Confirmer l'arrêt"));
    await titre(page, "C'est arrêté");
    expect((await abonnements(courriel))[0]!.cancel_at).not.toBeNull();
    await page.goto("/famille/abonnement");
    await titre(page, "Votre abonnement est arrêté");
    await prete(page);
    await valider(bouton(page, "Reprendre l'abonnement"));
    await titre(page, "Votre abonnement est actif");
    expect((await abonnements(courriel))[0]!.cancel_at).toBeNull();
    await lien(page, "Demander un remboursement").click();
    await titre(page, "Demander un remboursement");
    await prete(page);
    await bouton(page, "Envoyer la demande").dblclick();
    await titre(page, "Votre demande est envoyée");
    const demandes = await base(async (c) => (await c.query("select 1 from refunds r join users u on u.id = r.requested_by where u.email = $1", [courriel])).rowCount);
    expect(demandes).toBe(1);
  });

  test("aucun écran ne déborde à 320 px, et chaque lien mène quelque part", async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await ouvrir(browser, { viewport: { width: 320, height: 700 } });
    const [f] = await factures(courriel);
    const vus = new Set<string>();
    for (const a of ["/famille/abonnement", "/famille/abonnement/offre", "/famille/abonnement/carte", "/famille/abonnement/changer", "/famille/abonnement/changer/merci", "/famille/abonnement/merci", "/famille/abonnement/arreter", "/famille/abonnement/remboursement", "/famille/abonnement/remboursement/envoye", "/famille/abonnement/regler/merci", `/recus/${f!.number}`]) {
      await page.goto(a);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await deborde(page), a).toBeLessThanOrEqual(0);
      for (const h of await page.locator("a[href]").evaluateAll((l) => l.map((x) => x.getAttribute("href") ?? ""))) vus.add(h.split("#")[0]!);
    }
    const absents: string[] = [];
    for (const h of vus) if (h.startsWith("/") && (await page.request.get(h, { maxRedirects: 0 })).status() === 404) absents.push(h);
    expect(absents).toEqual([]);
  });

  test("l'équipe rend une partie : motif, confirmation, un seul remboursement", async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await (await browser.newContext({ storageState: session("admin") })).newPage();
    surveiller(page);
    const [f] = await factures(courriel);
    await page.goto(`/admin/paiements/${f!.id}`);
    await titre(page, "Paiement de Iris Roy");
    await prete(page);
    await bouton(page, "Rembourser").click();
    await expect(page.getByText("Écrivez un motif de trois lettres ou plus.")).toBeVisible();
    await page.getByLabel(/^Motif/).fill("Panne vérifiée");
    await page.getByRole("radio", { name: /Une partie/ }).or(bouton(page, /Une partie/)).first().click();
    await page.getByRole("textbox", { name: "Montant" }).fill("2,00");
    await page.getByLabel("Raison").selectOption("panne");
    await bouton(page, "Rembourser").click();
    await expect(page.getByRole("heading", { name: /^Rendre 2,00\s\$ à Iris Roy/ })).toBeVisible();
    await bouton(page, "Oui, rembourser").dblclick();
    await page.waitForURL(`**/admin/paiements/${f!.id}/rembourse`);
    await titre(page, /2,00\s\$/);
    await expect.poll(() => base(async (c) => (await c.query<{ amount_cents: number; status: string }>("select amount_cents, status from refunds where invoice_id = $1 and status <> 'demande'", [f!.id])).rows)).toEqual([{ amount_cents: 200, status: "rembourse" }]);
  });
});

test.describe("un enseignant prend l'offre Pro", () => {
  const courriel = `pro.${marque}@exemple.ca`;
  test.beforeAll(() => creer(courriel, "Théo Roy", "enseignant"));
  test("payer 10,34 $, voir son usage, puis arrêter", async ({ page }) => {
    test.setTimeout(120_000);
    await entrerParCourriel(page, courriel);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/enseignant/abonnement/paiement");
    await prete(page);
    await page.getByLabel("Courriel du reçu").fill(courriel);
    await page.getByLabel("Province ou territoire").selectOption("QC");
    await page.getByLabel("Code postal").fill("G1R 2B5");
    await expect(page.getByRole("radio", { name: "Elle accepte", exact: true })).toBeVisible();
    expect(await deborde(page)).toBeLessThanOrEqual(0);
    await page.getByRole("checkbox").press("Space");
    await valider(bouton(page, /^S.abonner pour 10,34\s\$$/));
    await titre(page, "C'est payé, merci !");
    for (const a of ["", "/paiement", "/carte", "/arreter"]) {
      await page.goto(`/enseignant/abonnement${a}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await deborde(page), a).toBeLessThanOrEqual(0);
    }
    await prete(page);
    await valider(bouton(page, "Confirmer l'arrêt"));
    await titre(page, "C'est arrêté");
    expect(await abonnements(courriel)).toEqual([expect.objectContaining({ plan: "pro", status: "actif", cancel_at: expect.any(Date) })]);
  });
});

test.describe("un enfant", () => {
  test.use({ storageState: session("eleve") });
  test("n'ouvre aucun écran de paiement et ne voit aucun prix", async ({ page }) => {
    test.setTimeout(90_000);
    for (const a of ["/famille/abonnement", "/famille/abonnement/offre", "/famille/abonnement/paiement", "/enseignant/abonnement/paiement", "/famille/abonnement/remboursement", "/recus/ARC-2026-00001"]) {
      await page.goto(a);
      expect(new URL(page.url()).pathname, a).not.toMatch(/abonnement|recus/);
    }
    for (const a of ["/eleve", "/eleve/profil", "/eleve/reglages", "/eleve/classes", "/eleve/nouvelles", "/eleve/pause"]) {
      await page.goto(a);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      expect(await page.locator("body").innerText(), a).not.toMatch(/\d\s*\$|abonne/i);
      expect(await page.locator("a[href*=abonnement], a[href*=tarifs]").count(), a).toBe(0);
    }
  });
});
