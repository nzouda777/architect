import { expect, test, type Page } from "@playwright/test";
import { base, oublierLesEssais } from "./aide/base";
import { courriels, lienRecu } from "./aide/courriels";
import { pageLente } from "./aide/lente";

// Parcours 1 à 4 de docs/flows.md, pour la partie publique. Les écrans des autres lots s'arrêtent à leur adresse.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const lien = (page: Page, name: string | RegExp) => page.locator("main").getByRole("link", { name });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

/** Toute erreur dans la console fait échouer le parcours. Une page introuvable en laisse une, attendue. */
const erreurs: string[] = [];
test.beforeEach(async ({ page }) => {
  erreurs.length = 0;
  page.on("console", (m) => m.type() === "error" && !/status of 404/.test(m.text()) && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
});
test.afterEach(() => expect(erreurs).toEqual([]));

let numero = 0;
const neuve = (nom: string) => `${nom}.${Date.now().toString(36)}${numero++}@exemple.ca`;

const PAGES = ["/", "/fonctionnalites", "/tarifs", "/inscription", "/a-propos", "/contact", "/confiance/confidentialite", "/enseignants", "/familles", "/ecoles", "/ecoles/soumission", "/jeux", "/jeux/tri", "/jeux/bingo", "/aide", "/aide/accord-des-parents", "/statut", "/une-ile-inconnue"];

test.describe("1. un enseignant découvre et essaie", () => {
  test("de l'accueil au compte : le courriel suit sans passer par l'adresse, et rien n'est perdu", async ({ page }) => {
    await oublierLesEssais();
    const courriel = neuve("prof");
    const debut = Date.now() - 1000;
    const adresses: string[] = [];
    page.on("request", (r) => adresses.push(r.url()));
    await page.goto("/");
    await page.getByPlaceholder(/courriel/i).first().fill(courriel);
    await page.keyboard.press("Enter");
    await page.waitForURL("**/inscription");
    await expect(page.getByLabel("Votre courriel")).toHaveValue(courriel);
    await bouton(page, "Recevoir mon lien de connexion").click();
    await titre(page, "À qui enseignez-vous ?");
    await expect(page.getByRole("status")).toContainText(courriel);
    await bouton(page, "5e année").click();
    await page.getByLabel("Province").selectOption({ label: "Ontario" });
    await bouton(page, "Continuer").click();
    await titre(page, "Quelle leçon voulez-vous réviser ?");
    // Vide : la page le dit et reste là.
    await bouton(page, "Voir mon jeu").click();
    await expect(page.getByLabel("Collez quelques lignes")).toHaveAttribute("aria-invalid", "true");
    await bouton(page, "Choisir une leçon d'exemple").click();
    await expect(page.getByLabel("Collez quelques lignes")).toHaveValue(/^L'eau existe/);
    await page.getByLabel("Collez quelques lignes").fill("Le castor construit un barrage.");
    await page.reload();
    await titre(page, "À qui enseignez-vous ?");
    await expect(bouton(page, "5e année")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByLabel("Province")).toHaveValue("ON");
    await bouton(page, "Continuer").click();
    await expect(page.getByLabel("Collez quelques lignes")).toHaveValue("Le castor construit un barrage.");
    await bouton(page, "Voir mon jeu").click();
    await titre(page, "Regardez vos courriels");
    await page.goto(await lienRecu(courriel, debut));
    await page.waitForURL("**/enseignant");
    const { rows } = await base((c) => c.query<{ spaces: string[] }>("select spaces from users where email = $1", [courriel]));
    expect(rows[0]?.spaces).toEqual(["enseignant"]);
    expect(adresses.filter((a) => /castor|%40exemple|@exemple/.test(a))).toEqual([]);
  });
  test("une adresse incomplète est dite près du champ, et reste écrite", async ({ page }) => {
    await oublierLesEssais();
    await page.goto("/inscription");
    await page.getByLabel("Votre courriel").fill("prof@");
    await bouton(page, "Recevoir mon lien de connexion").click();
    await expect(page.getByLabel("Votre courriel")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Votre courriel")).toHaveValue("prof@");
  });
  test("par les pages : enseignants, jeux, un essai, puis l'inscription", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name: "Enseignants" }).click();
    await titre(page, /^Gardez vos soirées/);
    await lien(page, "Voir les jeux").click();
    await titre(page, "Treize façons de réviser");
    await bouton(page, "Mathématique").click();
    await expect(page.locator("main").getByRole("heading", { level: 2, name: "Pont des phrases" })).toHaveCount(0);
    await bouton(page, "Tous").click();
    await page.goto("/jeux/tri");
    await titre(page, "Marché du tri");
    await expect(page.getByText("Rien n'est enregistré.")).toBeVisible();
    await page.goto("/jeux");
    await lien(page, "Créer mon premier jeu").click();
    await page.waitForURL("**/inscription");
  });
  test("lire d'abord : fonctionnalités, tarifs, inscription", async ({ page }) => {
    await page.goto("/fonctionnalites");
    await titre(page, /^Tout pour enseigner/);
    await page.getByRole("banner").getByRole("link", { name: "Tarifs" }).click();
    await page.waitForURL("**/tarifs");
    await page.getByRole("banner").getByRole("link", { name: "Essai gratuit" }).click();
    await page.waitForURL("**/inscription");
  });
});

test("2. une famille découvre et arrive à la création du compte parent", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Familles" }).click();
  await titre(page, "Un temps d'écran qui fait avancer");
  await lien(page, "Voir l'offre Famille").click();
  await page.waitForURL("**/tarifs");
  await page.goBack();
  await lien(page, "Créer un compte parent").first().click();
  await page.waitForURL("**/inscription/parent");
});

test.describe("3. une école demande un prix", () => {
  test("de l'estimateur à la confirmation, avec le courriel et le dossier", async ({ page }) => {
    await oublierLesEssais();
    const courriel = neuve("direction");
    const debut = Date.now() - 1000;
    await page.goto("/ecoles");
    await lien(page, "Nous parler").click();
    await page.waitForURL("**/contact");
    await page.goto("/tarifs");
    await page.getByRole("slider").fill("500");
    await lien(page, "Recevoir une soumission").click();
    await page.waitForURL("**/ecoles/soumission?eleves=500");
    await expect(page.getByLabel("Nombre d'élèves")).toHaveValue("500");
    await expect(page.getByRole("checkbox")).toHaveAttribute("aria-checked", "false");
    await page.getByLabel("Nombre d'élèves").fill("340");
    await expect(page.getByText("1 954,58 $")).toBeVisible();
    await page.getByLabel("Province").selectOption({ label: "Ontario" });
    await expect(page.getByText("1 921,00 $")).toBeVisible();
    await page.getByLabel("École ou centre de services").fill("École des Érables");
    await page.getByLabel("Votre nom").fill("Karim Haddad");
    await page.getByLabel("Courriel", { exact: true }).fill("direction@yopmail.com");
    await bouton(page, "Recevoir ma soumission").click();
    await expect(page.getByText(/temporaire/)).toBeVisible();
    // Rien n'est perdu après un refus.
    await expect(page.getByLabel("École ou centre de services")).toHaveValue("École des Érables");
    await expect(page.getByLabel("Province")).toHaveValue("ON");
    await page.getByLabel("Courriel", { exact: true }).fill(courriel);
    await page.getByRole("checkbox").click();
    await bouton(page, "Recevoir ma soumission").click();
    await page.waitForURL("**/ecoles/soumission/envoyee");
    await titre(page, "Votre soumission est partie");
    await expect(page.getByText(courriel)).toBeVisible();
    await expect(page.getByText(/démonstration/)).toBeVisible();
    await expect(page.getByText(/PDF de 2 pages/)).toBeVisible();
    const exemple = page.waitForEvent("download");
    await lien(page, "Voir un exemple de facture").click();
    expect((await exemple).suggestedFilename()).toBe("exemple-de-facture-architect.pdf");
    await expect.poll(async () => (await courriels(courriel, debut)).map((c) => c.sujet)).toEqual(["Votre soumission Architect"]);
    const { rows } = await base((c) => c.query("select seats, total_cents, wants_demo from quotes where contact_email = $1", [courriel]));
    expect(rows).toEqual([{ seats: 340, total_cents: 192_100, wants_demo: true }]);
  });
  test("la confirmation n'existe que pour qui a demandé", async ({ page }) => {
    await page.goto("/ecoles/soumission/envoyee");
    await page.waitForURL("**/ecoles/soumission");
  });
});

test.describe("4. quelqu'un cherche de l'aide", () => {
  test("chercher sans accents, lire, donner son avis, écrire", async ({ page }) => {
    await oublierLesEssais();
    await page.goto("/aide");
    await page.getByLabel("Chercher une réponse").fill("autorisation de la mere");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 2, name: /réponse/ }).first()).toBeFocused();
    await lien(page, /accord des parents/).first().click();
    await page.waitForURL("**/aide/accord-des-parents");
    await bouton(page, "Non").click();
    await expect(page.getByText(/^Merci\. Votre avis/)).toBeVisible();
    await lien(page, "Dites-nous ce qui manque").click();
    await page.waitForURL("**/contact");
    const courriel = neuve("contact");
    await bouton(page, "Parent").click();
    await page.getByLabel("Votre nom").fill("Lou Parent");
    await page.getByLabel("Votre courriel").fill(courriel);
    await bouton(page, "Envoyer").click();
    await expect(page.getByLabel("Comment pouvons-nous vous aider ?")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Votre nom")).toHaveValue("Lou Parent");
    await page.getByLabel("Comment pouvons-nous vous aider ?").fill("Bonjour, une question.");
    await bouton(page, "Envoyer").click();
    await expect(page.getByRole("heading", { level: 2, name: "Merci, c'est reçu" })).toBeFocused();
    const { rows } = await base((c) => c.query("select contact_role, source from support_tickets where contact_email = $1", [courriel]));
    expect(rows).toEqual([{ contact_role: "parent", source: "contact" }]);
  });
  test("page lente : la recherche attend, et rien ne part après le message « trop tard »", async ({ page }) => {
    let laisser = await pageLente(page, "/aide");
    await page.getByLabel("Chercher une réponse").fill("accord");
    await page.keyboard.press("Enter");
    await expect(page.getByText("L'envoi part tout seul")).toBeVisible();
    laisser();
    await expect(page.getByRole("heading", { level: 2, name: /réponse/ }).first()).toBeFocused();
    expect(new URL(page.url()).search).toBe("");

    await page.clock.install();
    laisser = await pageLente(page, "/aide");
    await page.getByLabel("Chercher une réponse").fill("accord");
    await page.keyboard.press("Enter");
    await expect(page.getByText("L'envoi part tout seul")).toBeVisible();
    await page.clock.fastForward(16_000);
    await expect(page.getByText("Rien n'est parti")).toBeVisible();
    laisser();
    // La page est enfin prête : le message s'efface, le texte reste, et l'envoi attend un nouveau geste.
    await expect(page.getByText("Rien n'est parti")).toHaveCount(0);
    await expect(page.getByLabel("Chercher une réponse")).toHaveValue("accord");
    await expect(page.getByRole("heading", { level: 2, name: /\d+ réponse/ })).toHaveCount(0);
    await bouton(page, "Chercher").click();
    await expect(page.getByRole("heading", { level: 2, name: /réponse/ }).first()).toBeFocused();
  });
  test("aucune réponse : on propose d'écrire", async ({ page }) => {
    await page.goto("/aide");
    await page.getByLabel("Chercher une réponse").fill("xylophone");
    await bouton(page, "Chercher").click();
    await expect(page.getByText("Aucune réponse trouvée")).toBeVisible();
    await lien(page, "Écrire à une personne").click();
    await page.waitForURL("**/contact");
  });
  test("une page inconnue répond 404 et mène à l'aide", async ({ page }) => {
    expect((await page.goto("/une-ile-inconnue"))?.status()).toBe(404);
    await titre(page, "Cette île n'est pas sur la carte");
    await lien(page, "Chercher dans l'aide").click();
    await page.waitForURL("**/aide");
  });
  test("l'état du service dit l'heure de la mesure, et ne devine rien", async ({ page }) => {
    await base((c) => c.query("delete from service_checks"));
    await page.goto("/statut");
    const jeux = page.locator("main div").filter({ hasText: /^Jeux et classes/ }).first();
    await expect(jeux).toBeVisible();
    await expect(page.getByText("En service", { exact: true })).toHaveCount(1);
    await expect(page.getByText("Non mesuré", { exact: true })).toHaveCount(4);
    await expect(page.getByText(/^Vérifié le .* à \d+ h/)).toBeVisible();
    await expect(page.getByText(/exemple/)).toHaveCount(0);
  });
});

test("l'inscription se fait au clavier seul", async ({ page }) => {
  await oublierLesEssais();
  await page.goto("/inscription");
  await page.getByLabel("Votre courriel").focus();
  await page.keyboard.type(neuve("clavier"));
  await page.keyboard.press("Enter");
  // Le titre de l'étape reçoit le focus : la touche Tab continue au bon endroit.
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(bouton(page, "3e année")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(bouton(page, "3e année")).toHaveAttribute("aria-pressed", "true");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
  await expect(bouton(page, "Continuer")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Quelle leçon voulez-vous réviser ?" })).toBeFocused();
  await bouton(page, "Étape précédente").press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "À qui enseignez-vous ?" })).toBeFocused();
});

test("à 320 px, le contenu et le pied ne débordent pas, et chaque page a un seul titre principal", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 700 });
  for (const chemin of PAGES) {
    await page.goto(chemin);
    const m = await page.evaluate(() => {
      const large = document.documentElement.clientWidth;
      // Un aperçu est coupé exprès ; un tableau défile dans son cadre.
      const hors = [...document.querySelectorAll<HTMLElement>("main *, footer *")].filter((e) => {
        const r = e.getBoundingClientRect();
        if (!r.width || r.right <= large + 1 || e.closest("[data-apercu], svg, [aria-hidden=true]")) return false;
        for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return false;
        return true;
      });
      return { defile: document.documentElement.scrollWidth - large, hors: hors.slice(0, 3).map((e) => `${e.tagName} ${e.textContent?.slice(0, 40)}`), h1: [...document.querySelectorAll("h1")].filter((h) => !h.closest("[data-apercu]")).length };
    });
    expect(m, chemin).toEqual({ defile: 0, hors: [], h1: 1 });
  }
});

test("sous 390 px, l'en-tête tient dans l'écran avec des cibles de 44 px", async ({ page }) => {
  for (const width of [320, 360, 389]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/aide");
    for (const cible of [page.locator("header summary"), page.locator("header").getByRole("link", { name: "Essai gratuit" })]) {
      const cadre = (await cible.boundingBox())!;
      expect(cadre.x + cadre.width).toBeLessThanOrEqual(width);
      expect(Math.min(cadre.width, cadre.height)).toBeGreaterThanOrEqual(44);
    }
  }
});

test("à 320 px, un écran montré en réduction tient dans la page", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const chemin of ["/", "/fonctionnalites", "/a-propos", "/inscription", "/enseignants", "/familles", "/ecoles"]) {
    await page.goto(chemin);
    // Le cadre de l'aperçu compte aussi, d'où le parent.
    const cadres = await page.locator("[data-apercu]").evaluateAll((l) => l.flatMap((e) => [e, e.parentElement!]).map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
    expect(cadres.length, chemin).toBeGreaterThan(0);
    for (const [gauche, droite] of cadres) {
      expect(gauche, chemin).toBeGreaterThanOrEqual(0);
      expect(droite, chemin).toBeLessThanOrEqual(320);
    }
  }
});

test("aucun lien public ne mène à une page absente", async ({ page, request }) => {
  test.setTimeout(120_000);
  const vus = new Map<string, string>();
  for (const chemin of PAGES) {
    await page.goto(chemin);
    for (const h of await page.locator("a[href^='/']").evaluateAll((as) => as.filter((a) => !a.closest("[inert]")).map((a) => a.getAttribute("href")!))) if (!vus.has(h)) vus.set(h, chemin);
  }
  expect(vus.size).toBeGreaterThan(40);
  const morts: string[] = [];
  for (const [h, depuis] of vus) {
    const r = await request.get(h);
    if (r.status() !== 200) morts.push(`${h} (${r.status()}) depuis ${depuis}`);
  }
  expect(morts).toEqual([]);
});

test("moteurs de recherche : plan du site exact, espaces privés exclus, données structurées sans avis", async ({ request, page }) => {
  const plan = await (await request.get("/sitemap.xml")).text();
  const adresses = [...plan.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
  expect(new Set(adresses).size).toBe(adresses.length);
  for (const a of adresses) expect((await request.get(a)).status(), a).toBe(200);
  expect(adresses.filter((a) => /^\/(?:enseignant|famille|ecole|admin|eleve|ref|connexion)(?:\/|$)/.test(a))).toEqual([]);
  expect(await (await request.get("/robots.txt")).text()).toMatch(/Disallow: \/ref\//);
  for (const chemin of ["/", "/aide/accord-des-parents"]) {
    await page.goto(chemin);
    const donnees = await page.locator('script[type="application/ld+json"]').textContent();
    expect(() => JSON.parse(donnees ?? "") as unknown).not.toThrow();
    expect(donnees).not.toMatch(/rating|review|offer/i);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
  }
});
