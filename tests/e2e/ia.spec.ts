import { expect, test, type Page } from "@playwright/test";
import { archive } from "./aide/archive";
import { base, oublierLesEssais } from "./aide/base";
import { prete } from "./aide/prete";
import { entrerParCourriel, session } from "./aide/sessions";
import { attendreMonTour } from "./aide/tour";

// D'un cours à un jeu donné : parcours 30 et 53 de docs/flows.md, avec le faux modèle local. Aucun service n'est appelé.

const violations: string[] = [];
test.beforeEach(({ page }) => {
  violations.length = 0;
  page.on("console", (m) => /Content Security Policy|hydrat/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
});
test.afterEach(() => expect(violations).toEqual([]));

const aller = async (page: Page, chemin: string) => {
  await page.goto(chemin);
  await expect(page.locator("main h1").first()).toBeVisible();
  await prete(page);
};
const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const marque = Date.now().toString(36);
const COURS = `Le castor bâtit un barrage avec des branches. Sa queue plate frappe l'eau pour avertir sa famille. Le castor coupe les arbres avec ses grandes dents. Sa hutte garde le castor au chaud pendant l'hiver. Le barrage retient l'eau et forme un étang. L'étang nourrit la truite, la loutre et le canard.`;
const effacer = (motif = marque) =>
  base(async (c) => {
    const jeux = "(select id from games where course_id in (select id from courses where title like $1))";
    await c.query(`delete from library_items where game_id in ${jeux}`, [`%${motif}%`]);
    await c.query(`delete from ai_jobs where course_id in (select id from courses where title like $1)`, [`%${motif}%`]);
    await c.query(`delete from game_versions where game_id in ${jeux}`, [`%${motif}%`]);
    await c.query(`delete from games where course_id in (select id from courses where title like $1)`, [`%${motif}%`]);
    await c.query(`delete from courses where title like $1`, [`%${motif}%`]);
  });
const quota = (courriel: string) => base(async (c) => (await c.query<{ n: number }>("select coalesce(sum(used), 0)::int as n from usage_counters where counter = 'jeu_ia' and user_id = (select id from users where email = $1)", [courriel])).rows[0]!.n);
const mel = "melanie.gagnon@exemple.ca";
const deposer = async (page: Page, titre: string, texte = COURS) => {
  await page.getByLabel("Titre", { exact: true }).fill(titre);
  await page.getByLabel("Texte du cours").fill(texte);
  await bouton(page, "Proposer des jeux").click();
};
const large = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test.describe("Mélanie", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: session("enseignant") });
  let rendre: () => Promise<void>;
  let avant = 0;
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    rendre = await attendreMonTour();
    await oublierLesEssais();
    avant = await quota(mel);
  });
  test.afterAll(async () => {
    await effacer();
    await base((c) => c.query("update usage_counters set used = $1 where counter = 'jeu_ia' and user_id = (select id from users where email = $2)", [avant, mel]));
    await rendre();
  });

  test("déposer un cours : un nom d'élève l'arrête, puis un jeu est relu, validé et donné", async ({ page }) => {
    test.setTimeout(90_000);
    await aller(page, "/enseignant/cours/ajouter");
    await expect(page.getByText("Mode d'essai : un faux modèle")).toBeVisible();
    await deposer(page, `Le castor ${marque}`, `${COURS} Travail de Léa T.`);
    await expect(page.getByRole("alert").filter({ hasText: "un nom ou une adresse" })).toContainText("Léa T.");
    expect((await base((c) => c.query("select 1 from courses where title like $1", [`%${marque}%`]))).rowCount).toBe(0);
    await page.getByLabel("Texte du cours").fill(COURS);
    await bouton(page, "Proposer des jeux").click();
    await expect(page.getByRole("heading", { level: 2, name: `Le castor ${marque}` })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: /jeux possibles sur 12/ })).toBeVisible({ timeout: 20_000 });
    await bouton(page, "Voir le cours").click();
    await expect(page.getByText("Sa queue plate frappe l'eau")).toBeVisible();

    await bouton(page, /^\? Tour de quiz/).click();
    await bouton(page, "Préparer ce jeu").click();
    const valider = bouton(page, "Valider ce jeu");
    await expect(valider).toBeVisible({ timeout: 20_000 });
    expect(await quota(mel)).toBe(avant + 1);
    await expect(page.getByText(/\(phrase \d\)/).first()).toBeVisible();
    // Une réponse vidée : le serveur refuse, l'écran dit quelle ligne, rien n'est validé.
    await bouton(page, "Modifier la réponse").first().click();
    const explication = page.getByLabel("Explication").first();
    const bonne = await explication.inputValue();
    await explication.fill("");
    await valider.click();
    await expect(page.getByText("La bonne réponse doit être un des choix, avec une explication.").first()).toBeVisible();
    await explication.fill(`${bonne}`);
    await valider.click();
    await expect(bouton(page, "Jeu validé")).toBeVisible();
    await expect(page.getByText("1 jeu validé à partir de ce cours")).toBeVisible();
    await page.getByRole("link", { name: /^Donner à / }).click();
    await page.waitForURL(/\/enseignant\/defis\/nouveau\?jeu=/);
    await expect(page.getByRole("heading", { level: 1, name: "Donner un défi" })).toBeVisible();
    await expect(page.getByText(`Tour de quiz : Le castor ${marque}`).first()).toBeAttached();
  });

  test("le studio en quatre étapes, au clavier ; « Précédent » du navigateur revient d'une étape", async ({ page }) => {
    test.setTimeout(90_000);
    await aller(page, "/enseignant/cours/nouveau");
    await page.getByLabel("Votre cours").fill(`Le castor ${marque}\n${COURS}`);
    const suite = async (nom: string | RegExp) => {
      await expect(bouton(page, nom)).toBeEnabled({ timeout: 20_000 });
      await bouton(page, nom).focus();
      await page.keyboard.press("Enter");
    };
    await suite("Analyser le cours");
    await expect(page.getByRole("heading", { name: "Que doivent retenir vos élèves ?" })).toBeVisible();
    await expect(page.getByText(/Dans le cours : «/).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("checkbox").first().focus();
    await page.keyboard.press("Space");
    await suite("Proposer des jeux");
    await expect(page).toHaveURL(/#jeux$/);
    await bouton(page, /Paires/).focus();
    await page.keyboard.press("Enter");
    // Le jeu est prêt avant que la page suivante soit lue : « Précédent » ne doit pas rendre la copie d'avant la préparation.
    const tard = /\/enseignant\/cours\/nouveau\?.*jeu=paires.*_rsc=/;
    await page.route(tard, async (r) => {
      await new Promise((ok) => setTimeout(ok, 4000));
      await r.continue();
    });
    await suite("Préparer le jeu");
    await expect(page.getByRole("heading", { name: "Relisez avant de publier" })).toBeVisible({ timeout: 20_000 });
    await page.unroute(tard);
    await expect(bouton(page, /^Publier pour/)).toBeDisabled();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Quel jeu pour ce cours ?" })).toBeVisible();
    await suite("Relire le jeu");
    // La page rechargée revient au même endroit.
    await page.reload();
    await prete(page);
    await expect(page.getByRole("heading", { name: "Relisez avant de publier" })).toBeVisible();
    const lignes = bouton(page, /^Valider$/);
    while (await lignes.count()) {
      const n = await lignes.count();
      await lignes.first().focus();
      await page.keyboard.press("Enter");
      await expect(lignes).toHaveCount(n - 1);
      await expect(bouton(page, /^Validé$/).first()).toBeEnabled();
    }
    await expect(page.getByText("Tout est validé. Vous pouvez publier.")).toBeVisible();
    await suite(/^Publier pour/);
    await page.waitForURL(/\/enseignant\/defis\/nouveau\?jeu=/);
  });

  test("un Word devient du texte ; une photo est refusée ; Google Drive dit la vérité", async ({ page }) => {
    await aller(page, "/enseignant/cours/ajouter");
    const w = (x: string) => `<w:p><w:r><w:t>${x}</w:t></w:r></w:p>`;
    const docx = archive({
      "[Content_Types].xml": `<Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      "word/document.xml": `<w:document><w:body>${w("Le lynx chasse le lièvre.")}${w("Sa fourrure est épaisse.")}</w:body></w:document>`,
    });
    const champ = page.locator('input[type="file"]');
    await champ.setInputFiles({ name: "cours.docx", mimeType: "application/octet-stream", buffer: docx });
    await expect(page.getByText("Le texte du fichier est prêt.")).toBeVisible();
    await expect(page.getByLabel("Texte du cours")).toHaveValue(/Le lynx chasse le lièvre\.\s+Sa fourrure est épaisse\./);
    await champ.setInputFiles({ name: "cours.docx", mimeType: "application/octet-stream", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3]) });
    await expect(page.getByText("Les photos ne sont pas encore ouvertes")).toBeVisible();
    await bouton(page, "Choisir dans Google Drive").click();
    await expect(page.getByText("Google Drive n'est pas encore ouvert.")).toBeVisible();
  });

  test("la leçon écrite avant l'inscription n'est oubliée qu'une fois enregistrée", async ({ page }) => {
    test.setTimeout(60_000);
    await aller(page, "/enseignant");
    const garder = (lecon: string) => page.evaluate((l) => localStorage.setItem("architect.preparation", JSON.stringify({ niveau: "5", province: "QC", lecon: l, le: Date.now() })), lecon);
    const reste = () => page.evaluate(() => localStorage.getItem("architect.preparation"));
    await garder(`${COURS} Travail de Léa T.`);
    await page.reload();
    await prete(page);
    await page.getByRole("link", { name: "Créer des jeux" }).click();
    await page.waitForURL("**/enseignant/cours/ajouter");
    await expect(page.getByLabel("Texte du cours")).toHaveValue(/Le castor bâtit/);
    await expect(page.getByLabel("Niveau")).toHaveValue("5");
    await page.getByLabel("Titre", { exact: true }).fill(`Ma leçon ${marque}`);
    await bouton(page, "Proposer des jeux").click();
    await expect(page.getByRole("alert").filter({ hasText: "un nom ou une adresse" })).toBeVisible();
    expect(await reste()).not.toBeNull();
    await page.getByLabel("Texte du cours").fill(COURS);
    await bouton(page, "Proposer des jeux").click();
    await page.waitForURL(/\/enseignant\/cours\?cours=/);
    await expect(page.getByRole("heading", { level: 2, name: `Ma leçon ${marque}` })).toBeVisible();
    expect(await reste()).toBeNull();
  });

  test("les vraies pages tiennent à 320 px", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 320, height: 700 });
    const id = (await base((c) => c.query<{ id: string }>("select id from courses where title like $1 order by created_at limit 1", [`%${marque}%`]))).rows[0]!.id;
    for (const chemin of ["/enseignant/cours", "/enseignant/cours/ajouter", `/enseignant/cours?cours=${id}&jeu=quiz`, "/enseignant/cours/nouveau", `/enseignant/cours/nouveau?cours=${id}#notions`, `/enseignant/cours/nouveau?cours=${id}#jeux`, `/enseignant/cours/nouveau?cours=${id}&jeu=quiz#relecture`]) {
      await page.goto("about:blank");
      await aller(page, chemin);
      expect(await large(page), chemin).toBeLessThanOrEqual(320);
    }
  });
});

test("quota gratuit atteint : PrfLimite, et les cours déjà déposés restent ouverts", async ({ page }) => {
  test.setTimeout(60_000);
  // Une enseignante neuve, sans école ni abonnement : cinq jeux par mois.
  const qui = `prof.limite.${marque}@exemple.ca`;
  await base(async (c) => {
    const id = "(select id from users where email = $1)";
    await c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Prof Limite', $1, true, '{enseignant}')", [qui]);
    await c.query(`insert into usage_counters (user_id, counter, period_start, used) values (${id}, 'jeu_ia', (date_trunc('month', now() at time zone 'America/Toronto'))::date, 5)`, [qui]);
    await c.query(`insert into courses (id, owner_id, title, subject, grade, status) values (gen_random_uuid(), ${id}, $2, 'sciences', 4, 'pret')`, [qui, `Le castor quota ${marque}`]);
    await c.query("insert into course_sentences (id, course_id, position, body) select gen_random_uuid(), (select id from courses where title = $1), n, p from unnest($2::text[]) with ordinality x(p, n)", [`Le castor quota ${marque}`, COURS.split(/(?<=\.) /)]);
  });
  try {
    await entrerParCourriel(page, qui);
    await aller(page, "/enseignant/cours");
    await expect(page.getByRole("heading", { level: 1, name: "Vous avez créé vos 5 jeux du mois" })).toBeVisible();
    await page.goto("/enseignant/cours/ajouter");
    await page.waitForURL(/\/enseignant\/cours$/);
    await page.getByRole("link", { name: "Voir mes cours", exact: true }).click();
    await expect(page.getByRole("heading", { level: 2, name: `Le castor quota ${marque}` })).toBeVisible();
    await bouton(page, /Tour de quiz/).click();
    await bouton(page, "Préparer ce jeu").click();
    await expect(page.getByText(/Tous vos jeux IA du mois sont créés\. Le compteur repart le /)).toBeVisible();
    expect(await quota(qui)).toBe(5);
  } finally {
    await effacer(`quota ${marque}`);
    await base((c) => c.query("delete from users where email = $1", [qui]));
  }
});

test.describe("l'équipe", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: session("admin") });
  test.beforeAll(oublierLesEssais);
  test.afterAll(() => effacer(`équipe ${marque}`));

  test("un cours de l'équipe va en relecture, jamais directement aux élèves", async ({ page }) => {
    test.setTimeout(90_000);
    await aller(page, "/admin/moteur-ia");
    await page.getByRole("link", { name: "Ajouter un cours" }).click();
    await page.waitForURL("**/admin/moteur-ia/ajouter");
    await deposer(page, `Le castor équipe ${marque}`);
    await expect(page.getByRole("heading", { level: 3, name: /jeux possibles sur 12/ })).toBeVisible({ timeout: 20_000 });
    await bouton(page, /^Aa Trouver le mot/).click();
    await bouton(page, "Préparer ce jeu").click();
    await bouton(page, "Valider ce jeu").click({ timeout: 20_000 });
    await expect(bouton(page, "Jeu validé")).toBeVisible();
    await bouton(page, "Envoyer en relecture").click();
    await expect(page.getByText("Envoyé. Vous retrouverez ces jeux dans « À valider ».")).toBeVisible();
    await aller(page, "/admin/contenus");
    await expect(page.getByText(`Trouver le mot : Le castor équipe ${marque}`).first()).toBeAttached();
    expect((await base((c) => c.query("select l.status from library_items l join games g on g.id = l.game_id where g.title like $1", [`%équipe ${marque}`]))).rows).toEqual([{ status: "en_attente" }]);
  });

  test("types et réglages : au clavier, gardés, et la relecture reste obligatoire", async ({ page }) => {
    test.setTimeout(60_000);
    await aller(page, "/admin/moteur-ia/types");
    const bingo = page.getByRole("switch", { name: "Proposer Bingo" });
    await bingo.focus();
    await page.keyboard.press("Space");
    await expect(bingo).toHaveAttribute("aria-checked", "false");
    await page.reload();
    await prete(page);
    await expect(bingo).toHaveAttribute("aria-checked", "false");
    await bingo.click();
    await expect(bingo).toHaveAttribute("aria-checked", "true");
    await page.getByRole("link", { name: "Réglages du modèle" }).click();
    await page.waitForURL("**/admin/moteur-ia/reglages");
    for (const n of ["Relecture humaine obligatoire", "Phrase source affichée", "Noms d’élèves bloqués"]) {
      await expect(page.getByRole("switch", { name: n })).toBeDisabled();
      await expect(page.getByRole("switch", { name: n })).toHaveAttribute("aria-checked", "true");
    }
    await page.getByLabel("Alerte de budget (%)").fill("130");
    await bouton(page, "Enregistrer les réglages").click();
    await expect(page.getByText("Entrez un nombre entier dans les limites permises.")).toBeVisible();
    await page.getByLabel("Alerte de budget (%)").fill("80");
    await bouton(page, "Enregistrer les réglages").click();
    await expect(page.getByText("Réglages enregistrés.")).toBeVisible();
  });

  test("les pages de l'équipe tiennent à 320 px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    for (const chemin of ["/admin/moteur-ia", "/admin/moteur-ia/ajouter", "/admin/moteur-ia/types", "/admin/moteur-ia/reglages"]) {
      await aller(page, chemin);
      expect(await large(page), chemin).toBeLessThanOrEqual(320);
    }
  });
});
