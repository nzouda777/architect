import { expect, test, type Page } from "@playwright/test";
import { base, eleveDemo } from "./aide/base";
import { courriels, lienRecu } from "./aide/courriels";
import { entrerParCourriel, session } from "./aide/sessions";

// Parcours 7 et 32 (côté parent), 11, 37 à 40 de docs/flows.md. Le parent qui ajoute, corrige et supprime est neuf : la famille de démonstration ne change pas.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const lien = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const violations: string[] = [];
test.beforeEach(({ page }) => {
  violations.length = 0;
  page.on("console", (m) => /Content Security Policy|Hydration|hydrat/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
});
test.afterEach(() => expect(violations).toEqual([]));

test.describe("un nouveau parent", () => {
  test.describe.configure({ mode: "serial" });
  const marque = Date.now().toString(36);
  const [courriel, second] = [`parent.${marque}@exemple.ca`, `autre.${marque}@exemple.ca`];
  test.beforeAll(() => base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Dana Roy', $1, true, '{famille}')", [courriel])));
  test.afterAll(() => base((c) => c.query("delete from students where created_by = (select id from users where email = $1)", [courriel])));
  const enfant = () => base(async (c) => (await c.query<{ id: string; first_name: string; last_initial: string; erase_by: Date | null }>("select id, first_name, last_initial, erase_by from students where created_by = (select id from users where email = $1)", [courriel])).rows[0]!);

  test("39 et 7. ajoute un enfant avec le code de sa classe, puis donne un accord point par point", async ({ page }) => {
    await entrerParCourriel(page, courriel, "famille");
    await titre(page, "Bonjour Dana");
    await lien(page, "Ajouter un enfant").first().click();
    await titre(page, "Ajouter un enfant");
    await bouton(page, "Continuer vers l’accord").click();
    await expect(page.getByLabel("Prénom")).toHaveAttribute("aria-invalid", "true");
    await page.getByLabel("Prénom").fill("Milo");
    await page.getByLabel("Année scolaire").selectOption("5");
    await page.getByLabel(/Code de sa classe/).fill("FAUX-0000");
    await bouton(page, "Continuer vers l’accord").click();
    await expect(page.getByText("Ce code n'existe pas")).toBeVisible();
    // Une réponse du serveur ne remet pas l'année à sa première valeur.
    await expect(page.getByLabel("Année scolaire")).toHaveValue("5");
    await page.getByLabel(/Code de sa classe/).fill("");
    await bouton(page, "Continuer vers l’accord").click();
    await titre(page, "Donnez votre accord pour Milo");
    // Aucune case cochée d'avance.
    for (const c of await page.getByRole("switch").all()) await expect(c).not.toBeChecked();
    await page.getByRole("switch", { name: /Créer son compte/ }).press("Space");
    await page.getByLabel("Votre nom complet, comme signature").fill("Dana Roy");
    await bouton(page, "Donner mon accord").click();
    await titre(page, "C'est noté, merci");
    const accords = await base(async (c) => (await c.query<{ scope: string; granted: boolean }>("select scope, granted from consents where student_id = $1 order by scope", [(await enfant()).id])).rows);
    expect(accords).toEqual([{ scope: "compte", granted: true }, { scope: "partage", granted: false }, { scope: "tournois", granted: false }]);
    await page.context().storageState({ path: `.sessions/parent-${marque}.json` });
  });

  test("40 et 11. corrige, reçoit la copie, retire un accord, puis supprime le compte de l'enfant", async ({ browser }) => {
    test.setTimeout(60_000);
    const contexte = await browser.newContext({ storageState: `.sessions/parent-${marque}.json` });
    const page = await contexte.newPage();
    await page.goto(`/famille/enfants/${(await enfant()).id}/donnees`);
    await titre(page, "Accord et données de Milo");

    await lien(page, "Corriger une information").click();
    await titre(page, "Corriger une information");
    await page.getByLabel("Initiale du nom").fill("Tremblay");
    await bouton(page, "Enregistrer la correction").click();
    await page.getByLabel("Prénom").fill("Mila");
    await expect(page.getByLabel("Initiale du nom")).toHaveAttribute("aria-invalid", "true");
    await page.getByLabel("Initiale du nom").fill("t");
    await bouton(page, "Enregistrer la correction").click();
    await titre(page, "Accord et données de Mila");
    expect(await enfant()).toMatchObject({ first_name: "Mila", last_initial: "T." });

    const avant = Date.now();
    await bouton(page, "Recevoir une copie").click();
    await page.waitForURL("**/donnees/copie");
    await expect(async () => {
      await page.reload();
      await titre(page, "Votre copie est prête");
    }).toPass({ timeout: 15_000 });
    await expect.poll(async () => (await courriels(courriel, avant)).length).toBe(1);
    expect((await courriels(courriel, avant))[0]!.texte).not.toMatch(/Mila|Milo/);
    const attente = page.waitForEvent("download");
    await lien(page, "Télécharger la copie").click();
    const f = await attente;
    expect(f.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(f.suggestedFilename()).not.toMatch(/mil/i);
    // L'adresse du fichier ne vaut rien sans la session du parent.
    const inconnu = await browser.newContext();
    expect((await inconnu.request.get(f.url(), { maxRedirects: 0 })).status()).not.toBe(200);
    await inconnu.close();
    await lien(page, "Retour").first().click();

    // Au clavier : retirer l'accord du compte ferme tout, tout de suite.
    const compte = page.getByRole("switch", { name: /Compte et progrès/ });
    await compte.focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("Le compte est fermé dès maintenant.")).toBeVisible();
    await expect(compte).toHaveAttribute("aria-checked", "false");

    await lien(page, "Supprimer son compte").click();
    await titre(page, "Supprimer le compte de Mila ?");
    await page.getByRole("textbox").fill("non");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
    await page.getByRole("textbox").fill("SUPPRIMER");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/compte/supprimer/confirme");
    const jours = ((await enfant()).erase_by!.getTime() - Date.now()) / 86_400_000;
    expect(jours).toBeGreaterThan(29);
    expect(jours).toBeLessThanOrEqual(30);
    await page.goto("/famille");
    await expect(page.getByText("Mila")).toHaveCount(0);
    await contexte.close();
  });

  test("invite un autre parent, change son nom et ses avis, puis se déconnecte", async ({ page }) => {
    await base((c) => c.query("with e as (insert into students (id, first_name, grade, origin, created_by) values (gen_random_uuid(), 'Rémi', 2, 'famille', (select id from users where email = $1)) returning id) insert into guardianships (user_id, student_id) select (select id from users where email = $1), id from e", [courriel]));
    await entrerParCourriel(page, courriel, "famille");
    await page.goto("/famille/compte");
    await titre(page, "Mon compte");
    await page.getByLabel("Nom").fill("Dana Roy-Côté");
    await bouton(page, "Enregistrer").click();
    await expect(page.getByText("C'est enregistré.")).toBeVisible();
    const nouvelles = page.getByRole("switch", { name: "Des nouvelles d'Architect" });
    const depart = await nouvelles.getAttribute("aria-checked");
    await nouvelles.click();
    await expect(nouvelles).not.toHaveAttribute("aria-checked", depart!);
    await expect(nouvelles).toBeEnabled();
    await page.reload();
    await expect(page.getByRole("switch", { name: "Des nouvelles d'Architect" })).not.toHaveAttribute("aria-checked", depart!);
    await expect(page.getByLabel("Nom")).toHaveValue("Dana Roy-Côté");

    await bouton(page, "Inviter un autre parent").click();
    await page.getByLabel("Son courriel").fill(courriel);
    await bouton(page, "Envoyer l'invitation").click();
    await expect(page.getByText("C'est votre propre adresse.")).toBeVisible();
    const debut = Date.now();
    await page.getByLabel("Son courriel").fill(second);
    await bouton(page, "Envoyer l'invitation").click();
    await expect(page.getByText("L'invitation est partie.")).toBeVisible();
    expect(await lienRecu(second, debut)).toContain("/invitation/ouvrir#jeton=");

    await bouton(page, "Me déconnecter").click();
    await page.waitForURL((u) => !u.pathname.startsWith("/famille"));
    await page.goto("/famille");
    await expect(page).toHaveURL(/connexion/);
  });
});

test.describe("Nadia, parent de Naomi", () => {
  test.use({ storageState: session("famille") });

  test("38. règle le temps de jeu au clavier, ajoute dix minutes, et le serveur s'en souvient", async ({ page }) => {
    const id = await eleveDemo("Naomi", "K.");
    const lire = () => base(async (c) => (await c.query("select * from play_limits where student_id = $1", [id])).rows[0] as Record<string, unknown> | undefined);
    const avant = await lire();
    try {
      await page.goto(`/famille/enfants/${id}/temps`);
      await titre(page, "Temps de jeu de Naomi");
      const ecole = page.getByRole("radiogroup", { name: "École" }).or(page.getByRole("group", { name: "École" }));
      await ecole.getByText("15 min", { exact: true }).click();
      await page.getByLabel("Pas après").selectOption("21:00");
      await bouton(page, "Enregistrer").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByText("C'est enregistré.")).toBeVisible();
      await expect(page.getByLabel("Pas après")).toHaveValue("21:00");
      await bouton(page, "Ajouter 10 minutes").click();
      await expect(page.getByText(/minutes en plus aujourd'hui|maximum est atteint/)).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Pas après")).toHaveValue("21:00");
      await expect(lien(page, "Voir l'écran")).toHaveAttribute("href", "/eleve/pause");
    } finally {
      await base(async (c) => {
        await c.query("delete from play_limits where student_id = $1", [id]);
        if (avant) await c.query(`insert into play_limits (${Object.keys(avant).join(", ")}) values (${Object.keys(avant).map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(avant));
      });
    }
  });

  test("37 et 32. lit le bilan, le télécharge, écrit à l'enseignante, puis signale", async ({ page, browser }) => {
    const id = await eleveDemo("Naomi", "K.");
    const debut = new Date();
    await page.goto(`/famille/enfants/${id}/bilan`);
    await titre(page, "Bilan de Naomi");
    const attente = page.waitForEvent("download");
    await lien(page, "Télécharger en PDF").click();
    expect((await attente).suggestedFilename()).toBe("bilan-architect.pdf");
    await lien(page, "Messages").first().click();
    await titre(page, "Messages");
    try {
      const texte = `Essai <img src=x onerror=alert(1)> ${debut.getTime()}`;
      await page.getByLabel("Votre message").fill(texte);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      // Le texte reste du texte.
      await expect(page.getByText(texte)).toBeVisible();
      await expect(page.locator("img[src=x]")).toHaveCount(0);
      await expect(page.getByLabel("Votre message")).toHaveValue("");
      await bouton(page, "Signaler cette conversation").click();
      await bouton(page, "Annuler").click();
      await expect(bouton(page, "Signaler cette conversation")).toBeVisible();
      // Un autre enseignant n'ouvre pas ce fil : la base ne le lui montre pas.
      const autre = await browser.newContext({ storageState: session("ecole") });
      expect(await (await autre.request.get("/ecole")).text()).not.toContain(String(debut.getTime()));
      await autre.close();
    } finally {
      await base((c) => c.query("delete from messages where body like 'Essai <img%'"));
    }
  });

  test("un parent n'ouvre rien d'un autre enfant", async ({ request }) => {
    const autre = await base(async (c) => (await c.query<{ id: string }>("select s.id from students s where not exists (select 1 from guardianships g join users u on u.id = g.user_id where g.student_id = s.id and u.email = 'nadia@exemple.ca') limit 1")).rows[0]!.id);
    for (const p of ["bilan", "bilan/pdf", "temps", "donnees", "donnees/copie", "donnees/copie/fichier", "donnees/supprimer"]) {
      const r = await request.get(`/famille/enfants/${autre}/${p}`, { maxRedirects: 0 });
      expect(r.status(), p).not.toBe(200);
    }
    expect((await request.get(`/famille/enfants/nouveau?enfant=${autre}`)).status()).toBe(404);
  });

  test("un formulaire envoyé avant que la page soit prête ne met rien dans l'adresse", async ({ request }) => {
    const id = await eleveDemo("Naomi", "K.");
    for (const a of ["compte", "messages", "enfants/nouveau", `enfants/${id}/temps`, `enfants/${id}/donnees`, `enfants/${id}/donnees/supprimer`]) {
      const formulaires = (await (await request.get(`/famille/${a}`)).text()).match(/<form[^>]*>/g) ?? [];
      expect(formulaires.length, a).toBeGreaterThan(0);
      expect(formulaires.filter((f) => !/method="post"/i.test(f)), a).toEqual([]);
    }
  });

  test("chaque lien mène à une adresse connue, et aucun écran ne déborde à 320 px", async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 700 });
    const id = await eleveDemo("Naomi", "K.");
    const e = `/enfants/${id}`;
    const vus = new Set<string>();
    for (const a of ["", `${e}/bilan`, `${e}/temps`, "/messages", `${e}/donnees`, `${e}/donnees/copie`, `${e}/donnees/supprimer`, `/enfants/nouveau`, `/enfants/nouveau?enfant=${id}`, "/compte"]) {
      const r = await page.goto(`/famille${a}`);
      expect(r!.status(), a).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), a).toBeLessThanOrEqual(0);
      if (process.env.VUES) await page.screenshot({ path: `${process.env.VUES}/fam-${a.replace(/[^a-z]+/gi, "-").slice(0, 60)}.png`, fullPage: true });
      for (const h of await page.locator("a[href]").evaluateAll((l) => l.map((x) => x.getAttribute("href") ?? ""))) vus.add(h.split("#")[0]!);
    }
    const absents: string[] = [];
    for (const h of vus) if (h.startsWith("/") && !h.endsWith("/fichier") && (await request.get(h, { maxRedirects: 0 })).status() === 404) absents.push(h);
    // Pause (espace élève) et abonnement (paiement) : écrans d'autres lots, pas encore construits. Tout autre lien mort fait échouer le test.
    expect(absents.filter((h) => !["/eleve/pause", "/famille/abonnement"].includes(h))).toEqual([]);
  });
});
