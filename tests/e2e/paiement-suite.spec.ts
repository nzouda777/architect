import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { base, oublierLesEssais } from "./aide/base";
import { courriels } from "./aide/courriels";
import { prete } from "./aide/prete";
import { entrerEquipe, entrerParCourriel } from "./aide/sessions";

// La suite des paiements dans un vrai navigateur : un renouvellement refusé puis réglé, un code d'école, une licence payée par carte ou par virement.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
/** Au clavier. */
const valider = async (b: Locator) => {
  await expect(b).toBeEnabled();
  await b.press("Enter");
};
const deborde = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), page.url()).toBeLessThanOrEqual(0);
const marque = Date.now().toString(36);
const etroit = { width: 320, height: 700 };
const violations: string[] = [];
const surveiller = (page: Page) => {
  page.on("console", (m) => /Content Security Policy|Hydration|hydrat|MISSING_MESSAGE/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
};
test.beforeEach(({ page }) => {
  violations.length = 0;
  surveiller(page);
});
test.afterEach(() => expect(violations).toEqual([]));

const creer = (courriel: string, nom: string, espaces: string[]) => base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), $2, $1, true, $3)", [courriel, nom, espaces]));
const abonnement = (courriel: string) => base(async (c) => (await c.query<{ status: string; client: string }>("select s.status, b.stripe_customer_id as client from subscriptions s join billing_customers b on b.id = s.customer_id join users u on u.id = b.user_id where u.email = $1", [courriel])).rows);
const factures = (courriel: string) => base(async (c) => (await c.query<{ status: string; total_cents: number }>("select i.status, i.total_cents from invoices i join billing_customers b on b.id = i.customer_id join users u on u.id = b.user_id where u.email = $1 order by i.issued_at, i.number", [courriel])).rows);
const objets = async (a: string) => (await courriels(a)).map((c) => c.sujet.replace(/[\u00a0\u202f]/g, " ")).filter((x) => x !== "Votre lien pour entrer");

/** Quelqu'un de la finance, avec un code tout neuf : celui des sessions partagées a peut-être plus de dix minutes. */
async function finance(page: Page) {
  const courriel = `finance.${marque}.${Date.now()}@exemple.ca`;
  await creer(courriel, "Lou Finance", []);
  await base((c) => c.query("insert into staff_roles (id, user_id, role) select gen_random_uuid(), id, 'finance' from users where email = $1", [courriel]));
  await entrerEquipe(page, courriel);
  await page.setViewportSize(etroit);
}

async function sAbonner(page: Page, courriel: string, chemin: string, reponse: string) {
  await page.goto(chemin);
  await prete(page);
  await page.getByLabel("Courriel du reçu").fill(courriel);
  await page.getByLabel("Province ou territoire").selectOption("QC");
  await page.getByLabel("Code postal").fill("H2X 1Y4");
  await page.getByRole("radio", { name: reponse, exact: true }).check();
  await page.getByRole("checkbox").press("Space");
  await valider(bouton(page, /^S.abonner pour/));
  await titre(page, "C'est payé, merci !");
}

test("AboEchec et AboRegle : le renouvellement est refusé, le courriel mène à la page, une autre carte règle tout, une seule fois", async ({ page }) => {
  test.setTimeout(150_000);
  const courriel = `retard.${marque}@exemple.ca`;
  await creer(courriel, "Iris Roy", ["famille"]);
  await entrerParCourriel(page, courriel, "famille");
  await sAbonner(page, courriel, "/famille/abonnement/paiement", "Elle accepte, puis refuse au renouvellement");
  await expect(page.getByText(courriel)).toBeVisible();
  const [a] = await abonnement(courriel);
  const dossier = join(process.cwd(), ".pgdata", "stripe-essai-echoir");
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, a!.client), "");
  // Le double lit l'échéance au prochain appel à Stripe.
  await page.goto("/famille/abonnement/carte");
  await expect.poll(async () => (await abonnement(courriel))[0]!.status, { timeout: 15_000 }).toBe("echec");
  await expect.poll(() => objets(courriel), { timeout: 15_000 }).toEqual(["Reçu de 8,04 $", "Votre paiement n'est pas passé"]);
  const lettre = (await courriels(courriel)).at(-1)!;
  await page.setViewportSize(etroit);
  await page.goto(/https?:\/\/\S+/.exec(lettre.texte)![0]);
  await titre(page, /n'est pas passé$/);
  await expect(page.getByText(/Nous réessayons le /)).toBeVisible();
  await deborde(page);
  await prete(page);
  await page.getByRole("radio", { name: "Elle refuse" }).check();
  await valider(bouton(page, /^Payer 8,04\s\$$/));
  await expect(page.getByText(/Cette carte a aussi été refusée/)).toBeVisible();
  expect((await factures(courriel)).map((f) => f.status)).toEqual(["payee", "echec"]);
  await page.getByRole("radio", { name: "Elle accepte", exact: true }).check();
  await valider(bouton(page, /^Payer 8,04\s\$$/));
  await titre(page, "Tout est réglé");
  expect(new URL(page.url()).pathname).toBe("/famille/abonnement/regler/merci");
  await deborde(page);
  expect(await factures(courriel)).toEqual([{ status: "payee", total_cents: 804 }, { status: "payee", total_cents: 804 }]);
  expect((await abonnement(courriel))[0]!.status).toBe("actif");
  await expect.poll(() => objets(courriel), { timeout: 15_000 }).toEqual(["Reçu de 8,04 $", "Votre paiement n'est pas passé", "Reçu de 8,04 $"]);
  // Rien à régler : la page renvoie ailleurs.
  await page.goto("/famille/abonnement/regler");
  await expect(bouton(page, /^Payer/)).toHaveCount(0);
});

test("code d'école : faux puis vrai, au clavier ; l'offre Pro s'arrête et le temps non utilisé revient", async ({ page }) => {
  test.setTimeout(150_000);
  const courriel = `code.${marque}@exemple.ca`;
  const code = `ESSAI-${marque.slice(-6).toUpperCase()}`;
  await creer(courriel, "Théo Roy", ["enseignant"]);
  await base(async (c) => {
    const { rows } = await c.query<{ id: string }>("insert into schools (id, name, province, status, join_code) values (gen_random_uuid(), $1, 'QC', 'active', $2) returning id", [`École du code ${marque}`, code]);
    await c.query("insert into licences (id, school_id, seats, price_per_seat_cents, starts_on, ends_on, status) values (gen_random_uuid(), $1, 100, 500, current_date - 1, current_date + 300, 'active')", [rows[0]!.id]);
  });
  await entrerParCourriel(page, courriel);
  await sAbonner(page, courriel, "/enseignant/abonnement/paiement", "Elle accepte");
  await page.setViewportSize(etroit);
  await page.goto("/enseignant/abonnement");
  await prete(page);
  await valider(bouton(page, "Entrer un code d'école"));
  const champ = page.getByLabel("Code de l'école");
  await champ.fill("FAUX-0000");
  await champ.press("Enter");
  await expect(page.getByText(/Ce code n'existe pas/)).toBeVisible();
  await deborde(page);
  await champ.fill(code.toLowerCase());
  await champ.press("Enter");
  await expect(page.getByText(/Vous êtes dans votre école/)).toBeVisible();
  await expect.poll(async () => (await abonnement(courriel))[0]!.status, { timeout: 15_000 }).toBe("arrete");
  // Quelques secondes ont servi : 10,33 $ ou 10,34 $ reviennent.
  await expect.poll(async () => (await objets(courriel)).slice().sort(), { timeout: 15_000 }).toEqual([expect.stringMatching(/^10,3[34] \$ remboursés$/), "Reçu de 10,34 $", "Votre abonnement est arrêté"]);
  expect((await courriels(courriel)).find((c) => c.sujet === "Votre abonnement est arrêté")!.texte).toContain("votre école paie maintenant votre accès");
  await deborde(page);
});

test.describe("licence d'école", () => {
  test.describe.configure({ mode: "serial" });
  const courriel = `licence.${marque}@exemple.ca`;
  const compta = `compta.${marque}@exemple.ca`;
  const nom = `École <b>Licence</b> ${marque}`;
  const lignes = () => base(async (c) => (await c.query<{ id: string; status: string; method: string | null; total_cents: number }>("select i.id, i.status, i.method, i.total_cents from invoices i join billing_customers b on b.id = i.customer_id join schools s on s.id = b.school_id where s.name = $1 order by i.issued_at", [nom])).rows);
  const etat = `.sessions/licence-${marque}.json`;
  test.beforeAll(async () => {
    await creer(courriel, "Renée Fortin", []);
    await base(async (c) => {
      await c.query("insert into schools (id, name, province, status, billing_email, billing_address) values (gen_random_uuid(), $1, 'QC', 'active', $2, '1, rue Neuve, Québec')", [nom, compta]);
      await c.query("insert into memberships (id, user_id, school_id, role, status) select gen_random_uuid(), u.id, s.id, 'direction', 'actif' from users u, schools s where u.email = $1 and s.name = $2", [courriel, nom]);
    });
  });
  test("EcoCarte et EcoPaye : 1 954,58 $, refus puis accord, au clavier et à 320 px", async ({ page }) => {
    test.setTimeout(150_000);
    await entrerParCourriel(page, courriel, "ecole");
    await page.context().storageState({ path: etat });
    await page.setViewportSize(etroit);
    await page.goto("/ecole/licence");
    await prete(page);
    await page.getByLabel("Nombre d'élèves").fill("340");
    await valider(bouton(page, "Payer par carte"));
    await page.waitForURL("**/ecole/licence/paiement");
    await titre(page, /^Payer 1\s954,58\s\$ par carte$/);
    await prete(page);
    await deborde(page);
    await page.getByRole("radio", { name: "Elle refuse" }).check();
    await valider(bouton(page, /^Payer 1\s954,58\s\$$/));
    await expect(page.getByText(/Votre carte a été refusée/)).toBeVisible();
    expect(await lignes()).toMatchObject([{ status: "ouverte" }]);
    await page.getByRole("radio", { name: "Elle accepte", exact: true }).check();
    await valider(bouton(page, /^Payer 1\s954,58\s\$$/));
    await titre(page, "La licence est active");
    await deborde(page);
    expect(await lignes()).toMatchObject([{ status: "payee", method: "carte", total_cents: 195_458 }]);
    await expect.poll(async () => (await objets(compta)).filter((x) => x.startsWith("Facture acquittée")).length, { timeout: 15_000 }).toBe(1);
    // Revenir payer : rien à payer.
    await page.goto("/ecole/licence/paiement");
    await page.waitForURL("**/ecole/licence");
  });
  test("virement : l'école reçoit sa facture, l'équipe le confirme avec une référence", async ({ browser }) => {
    test.setTimeout(150_000);
    await oublierLesEssais();
    await base((c) => c.query("update licences set starts_on = current_date - 360, ends_on = current_date + 5 where school_id = (select id from schools where name = $1)", [nom]));
    const chez = await (await browser.newContext({ storageState: etat })).newPage();
    surveiller(chez);
    await chez.goto("/ecole/licence");
    await prete(chez);
    await chez.getByLabel("Nombre d'élèves").fill("10");
    await valider(bouton(chez, "Recevoir la facture"));
    await chez.waitForURL("**/factures/ARC-E-*");
    await expect(chez.getByText(nom)).toBeVisible();
    await expect(chez.getByText("[RAISON SOCIALE D'ARCHITECT]")).toBeVisible();
    const facture = (await lignes()).find((x) => x.status === "ouverte")!;
    const page = await (await browser.newContext()).newPage();
    surveiller(page);
    await finance(page);
    await page.goto(`/admin/paiements/${facture.id}`);
    await prete(page);
    await deborde(page);
    await bouton(page, "Noter le virement").click();
    await expect(page.getByText("Écrivez la référence, trois lettres ou plus.")).toBeVisible();
    await page.getByLabel(/^Référence du virement/).fill("VIR-0148");
    await bouton(page, "Noter le virement").click();
    await valider(bouton(page, "Oui, c'est reçu"));
    await expect.poll(async () => (await lignes()).find((x) => x.id === facture.id)).toMatchObject({ status: "payee", method: "virement" });
    await chez.goto("/ecole/licence/paiement");
    await chez.waitForURL("**/ecole/licence");
  });
});

test("l'équipe refuse une demande ; la personne lit pourquoi", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const courriel = `refus.${marque}@exemple.ca`;
  await creer(courriel, "Iris Roy", ["famille"]);
  await entrerParCourriel(page, courriel, "famille");
  await sAbonner(page, courriel, "/famille/abonnement/paiement", "Elle accepte");
  await page.goto("/famille/abonnement/remboursement");
  await prete(page);
  await valider(bouton(page, "Envoyer la demande"));
  await titre(page, "Votre demande est envoyée");
  const [f] = await base(async (c) => (await c.query<{ id: string }>("select r.invoice_id as id from refunds r join users u on u.id = r.requested_by where u.email = $1", [courriel])).rows);
  const equipe = await (await browser.newContext()).newPage();
  surveiller(equipe);
  await finance(equipe);
  await equipe.goto(`/admin/paiements/${f!.id}`);
  await prete(equipe);
  await valider(bouton(equipe, "Refuser la demande"));
  await valider(bouton(equipe, "Oui, refuser"));
  await expect(equipe.getByText("Écrivez une phrase de dix lettres ou plus.")).toBeVisible();
  await deborde(equipe);
  await equipe.getByLabel("Ce que la personne lira").fill("Ce paiement a servi pendant tout le mois.");
  await equipe.getByLabel(/^Motif/).last().fill("Hors délai");
  await valider(bouton(equipe, "Oui, refuser"));
  await expect.poll(() => base(async (c) => (await c.query<{ status: string }>("select status from refunds where invoice_id = $1", [f!.id])).rows)).toEqual([{ status: "refuse" }]);
  await expect(bouton(equipe, "Oui, refuser")).toHaveCount(0);
  await page.reload();
  await titre(page, "Nous ne pouvons pas rembourser ce paiement");
  await expect(page.getByText(/Ce paiement a servi pendant tout le mois/)).toBeVisible();
  await expect.poll(() => objets(courriel), { timeout: 15_000 }).toEqual(["Reçu de 8,04 $", "Votre demande de remboursement"]);
});
