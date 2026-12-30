import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { base, eleveDemo, oublierLesEssais } from "./aide/base";
import { prete } from "./aide/prete";
import { montrerCarte, session } from "./aide/sessions";

// Parcours 6 (jusqu'aux îles), 22 (sans la partie), 25 et 26 de docs/flows.md. La classe, l'enseignante et l'élève sont neuves :
// la classe de démonstration ne change pas.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const lien = (page: Page, name: string | RegExp) => page.getByRole("link", { name, exact: typeof name === "string" });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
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

const id = { prof: randomUUID(), classe: randomUUID(), eleve: randomUUID(), lecon: randomUUID(), defi: randomUUID(), ecrit: randomUUID(), travail: randomUUID(), nouvelle: randomUUID() };
const marque = id.prof.slice(0, 8);
const etat = `.sessions/eleve-${marque}.json`;
const REPONSE = "Bravo <b>Lou</b> !\nAjoute un animal.";

test.describe("un élève", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(() =>
    base(async (c) => {
      const q = (s: string, v: unknown[] = []) => c.query(s, v);
      await q("insert into users (id, name, display_name, email, email_verified, spaces) values ($1, 'Rose Roy', 'Mme Roy', $2, true, '{enseignant}')", [id.prof, `rose.${marque}@exemple.ca`]);
      await q("insert into classes (id, name, grade, school_year, created_by) values ($1, '3e Z', 3, '2026-2027', $2)", [id.classe, id.prof]);
      await q("insert into class_teachers (class_id, user_id) values ($1, $2)", [id.classe, id.prof]);
      await q("insert into students (id, first_name, last_initial, grade, origin, created_by) values ($1, 'Lou', 'Z.', 3, 'classe', $2)", [id.eleve, id.prof]);
      await q("insert into enrollments (class_id, student_id) values ($1, $2)", [id.classe, id.eleve]);
      await q("insert into consents (student_id, scope, granted, version_id, signer_name) select $1, s, true, (select id from consent_versions order by version desc limit 1), 'Parent' from unnest(array['compte', 'partage']) s", [id.eleve]);
      await q("insert into lessons (id, owner_id, class_id, title, subject, status, minutes, pages, summary) values ($1, $2, $3, 'Les arbres', 'sciences', 'visible', 5, $4, 'Le tronc porte les branches.')", [id.lecon, id.prof, id.classe, JSON.stringify([["Le tronc porte les branches.", "Les racines boivent l'eau."], ["Les feuilles attrapent la lumière."]])]);
      await q("insert into assignments (id, class_id, created_by, title, game_id, lesson_id, status, opens_at, due_at, max_attempts) select $1, $2, $3, 'Trier la forêt', g.id, $4, 'ouvert', now() - interval '1 day', now() + interval '3 days', 3 from games g where g.owner_id is null and g.title = 'Marché du tri'", [id.defi, id.classe, id.prof, id.lecon]);
      await q("insert into assignments (id, class_id, created_by, kind, title, instructions, status) values ($1, $2, $3, 'texte', 'Raconte un arbre', 'Écris deux phrases.', 'ouvert')", [id.ecrit, id.classe, id.prof]);
      for (const d of [id.defi, id.ecrit]) await q("insert into assignment_targets (assignment_id, class_id, student_id) values ($1, $2, $3)", [d, id.classe, id.eleve]);
      await q("insert into submissions (id, assignment_id, class_id, student_id, body, status) values ($1, $2, $3, $4, 'Un arbre est grand.', 'corrige')", [id.travail, id.ecrit, id.classe, id.eleve]);
      await q("insert into feedback (submission_id, author_id, ideas, sentences, message, sent_at) values ($1, $2, 'tres_bien', 'a_revoir', $3, now())", [id.travail, id.prof, REPONSE]);
      await q("insert into notifications (id, student_id, kind, title, screen, target_id) values ($1, $2, 'correction', 'Ton travail est corrigé : Raconte un arbre', 'ElvRendu', $3)", [id.nouvelle, id.eleve, id.travail]);
    }),
  );
  test.afterAll(() =>
    base(async (c) => {
      await c.query("delete from students where id = $1", [id.eleve]);
      await c.query("delete from classes where id = $1", [id.classe]);
      await c.query("delete from users where id = $1", [id.prof]);
    }),
  );
  const ouvrir = async (browser: Browser, o: Parameters<Browser["newContext"]>[0] = {}) => {
    const page = await (await browser.newContext({ storageState: etat, ...o })).newPage();
    surveiller(page);
    return page;
  };

  test("6. entre pour la première fois, choisit son personnage au clavier et arrive aux îles", async ({ page }) => {
    await oublierLesEssais();
    await montrerCarte(page, id.eleve);
    await bouton(page, "Sapin").click();
    await page.waitForURL("**/eleve/bienvenue");
    await titre(page, "Bienvenue Lou !");
    await prete(page);
    await page.getByRole("group", { name: "Personnage" }).getByRole("button", { name: "Style 4" }).press("Enter");
    await page.getByRole("group", { name: "Casque" }).getByRole("button", { name: "Jaune" }).press("Space");
    const noms = page.getByRole("group", { name: "Pseudo" }).getByRole("button");
    await expect(noms).toHaveCount(6);
    const pseudo = (await noms.nth(2).textContent())!;
    await noms.nth(2).press("Enter");
    await bouton(page, "Entrer dans l'archipel").press("Enter");
    await page.waitForURL("**/eleve");
    await titre(page, "Où pars-tu jouer ?");
    await expect(page.getByText("Lou, niveau 1")).toBeVisible();
    await expect(page.getByText("0 briques")).toBeVisible();
    await expect(page.getByText("Mission de 3e Z")).toBeVisible();
    expect(await base(async (c) => (await c.query("select pseudo, avatar from students where id = $1", [id.eleve])).rows[0])).toEqual({ pseudo, avatar: { style: 4, casque: "jaune" } });
    await page.context().storageState({ path: etat });
  });

  test("22. de la mission au jeu : défi, leçon lue jusqu'au bout, puis le jeu de ce défi", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.goto("/eleve");
    await lien(page, "Partir en mission").click();
    await titre(page, "Trier la forêt");
    await expect(page.getByText("Défi de Mme Roy pour 3e Z")).toBeVisible();
    await expect(page.getByText("3 essais")).toBeVisible();
    await lien(page, "Relire la leçon").click();
    await titre(page, "Les arbres");
    await prete(page);
    await expect(page.getByText("Page 1 sur 2")).toBeVisible();
    await bouton(page, "Page suivante").press("Enter");
    await expect(page.getByText("Les feuilles attrapent la lumière.")).toBeVisible();
    // Le clavier suit le texte de la nouvelle page.
    expect(await page.evaluate(() => document.activeElement?.textContent)).toContain("Les feuilles");
    await bouton(page, "J'ai tout lu").click();
    await expect(page.getByText("C'est noté : tu as lu cette leçon.")).toBeVisible();
    expect(await base(async (c) => (await c.query("select 1 from lesson_reads where student_id = $1", [id.eleve])).rowCount)).toBe(1);
    await lien(page, "Jouer sur cette leçon").click();
    await titre(page, "Trier la forêt");
    await expect(lien(page, "Jouer maintenant")).toHaveAttribute("href", `/eleve/jeux/marche-du-tri?defi=${id.defi}`);
    await page.context().close();
  });

  test("25. une nouvelle, un travail corrigé, un texte amélioré", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.goto("/eleve");
    await lien(page, "Mes nouvelles").click();
    await titre(page, "Mes nouvelles");
    await bouton(page, "Voir : Ton travail est corrigé : Raconte un arbre").click();
    await page.waitForURL(`**/eleve/travaux/${id.travail}`);
    // La réponse de l'enseignante est du texte, jamais du HTML.
    await expect(page.getByText("Bravo <b>Lou</b> !")).toBeVisible();
    await expect(page.getByText("Phrases : à revoir")).toBeVisible();
    await prete(page);
    await bouton(page, "Améliorer mon texte").click();
    const zone = page.getByLabel("Change ce que tu veux");
    await expect(zone).toBeFocused();
    await expect(zone).toHaveValue("Un arbre est grand.");
    await bouton(page, "Envoyer mon texte").click();
    await expect(page.getByText("Ton texte n'a pas changé.")).toBeVisible();
    await expect(zone).toHaveValue("Un arbre est grand.");
    await zone.fill("Un arbre est grand. <i>Un pic</i> y habite.");
    await bouton(page, "Envoyer mon texte").click();
    await page.waitForURL((u) => u.pathname.startsWith("/eleve/travaux/") && !u.pathname.endsWith(id.travail));
    await expect(page.getByText("<i>Un pic</i> y habite.")).toBeVisible();
    await expect(page.getByText("Ton nouveau texte n'est pas encore lu.")).toBeVisible();
    await expect(bouton(page, "Améliorer mon texte")).toHaveCount(0);
    expect(await base(async (c) => (await c.query("select version, status from submissions where student_id = $1 order by version", [id.eleve])).rows)).toEqual([{ version: 1, status: "corrige" }, { version: 2, status: "rendu" }]);
    await page.context().close();
  });

  test("26. ses réglages le suivent sur un autre appareil, dès le premier affichage", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.goto("/eleve/profil");
    await lien(page, "Mes réglages").click();
    await titre(page, "Mes réglages");
    await prete(page);
    const enregistre = page.getByText("C'est enregistré.");
    await page.getByRole("switch", { name: /Lettres plus faciles/ }).press("Space");
    // Le bouton garde le clavier pendant l'envoi.
    await expect(page.getByRole("switch", { name: /Lettres plus faciles/ })).toBeFocused();
    // Trois choix de suite, sans attendre : aucun ne se perd.
    await page.getByRole("switch", { name: /Moins de mouvements/ }).press("Enter");
    await page.getByRole("switch", { name: /Couleurs très contrastées/ }).press("Enter");
    await bouton(page, "Très grande").press("Enter");
    await expect(enregistre).toBeVisible();
    expect(await base(async (c) => (await c.query("select easy_letters, less_motion, high_contrast, text_size, sounds from student_settings where student_id = $1", [id.eleve])).rows[0])).toEqual({ easy_letters: true, less_motion: true, high_contrast: true, text_size: "tres_grande", sounds: true });

    // Sans JavaScript, les réglages sont déjà dans la page reçue : aucun clignotement.
    const autre = await browser.newContext({ storageState: etat, javaScriptEnabled: false });
    const page2 = await autre.newPage();
    await page2.goto("/eleve");
    await expect(page2.locator("[data-lettres][data-calme][data-contraste][data-taille=tres_grande]")).toHaveCount(1);
    await autre.close();
    await page.goto("/eleve");
    await titre(page, "Où pars-tu jouer ?");
    expect(await page.locator("main svg").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
    expect(await page.getByRole("heading", { level: 1 }).evaluate((e) => parseFloat(getComputedStyle(e).letterSpacing))).toBeGreaterThan(0);
    await page.context().close();
  });

  test("26. rien ne sort de l'écran, même à 320 px avec les plus grandes lettres", async ({ browser }) => {
    test.setTimeout(90_000);
    const page = await ouvrir(browser);
    for (const width of [320, 390, 768])
      for (const chemin of ["", "/bienvenue", "/classes", `/defis/${id.defi}`, `/lecons/${id.lecon}`, `/travaux/${id.travail}`, "/profil", "/recherche", "/nouvelles", "/reglages"]) {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(`/eleve${chemin}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const trop = await page.evaluate(() => {
          const large = document.documentElement.clientWidth;
          // Un parent qui coupe ce qui dépasse le cacherait sans barre : chaque texte et chaque bouton est mesuré.
          return [...document.querySelectorAll("main a, main button, main p, main h1, main h2, main strong, main input, header a")].filter((e) => e.getBoundingClientRect().right > large + 1).map((e) => e.textContent?.slice(0, 40)).concat(document.documentElement.scrollWidth > large ? ["page"] : []);
        });
        expect.soft(trop, `${chemin || "/"} à ${width}`).toEqual([]);
      }
    await base((c) => c.query("delete from student_settings where student_id = $1", [id.eleve]));
    await page.context().close();
  });

  test("26. cherche avec ses mots, sans que rien n'aille dans l'adresse", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.goto("/eleve");
    await lien(page, "Chercher").click();
    const champ = page.getByLabel("Un jeu, une leçon, un mot");
    await champ.fill("moins");
    await expect(page.getByText("On a compris « soustraction ».")).toBeVisible();
    await expect(lien(page, "Jouer : Tour de calcul : les soustractions")).toBeVisible();
    await champ.fill("arbre");
    await champ.press("Enter");
    await lien(page, "Lire : Les arbres").press("Enter");
    await titre(page, "Les arbres");
    await page.goBack();
    await page.getByLabel("Un jeu, une leçon, un mot").fill("zzzz");
    await expect(page.getByText("On n'a rien trouvé.")).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
    await page.context().close();
  });

  test("26. la voix reste sur l'appareil : jamais une voix en ligne", async ({ browser }) => {
    for (const local of [true, false]) {
      const page = await ouvrir(browser);
      await page.addInitScript((localService) => {
        const dits: string[] = [];
        Object.assign(window, { dits, SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
        Object.defineProperty(window, "speechSynthesis", { value: Object.assign(new EventTarget(), { getVoices: () => [{ lang: "fr-CA", localService }], cancel: () => {}, speak: (u: { text: string; onend: () => void }) => (dits.push(u.text), setTimeout(() => u.onend(), 5)) }) });
      }, local);
      await page.goto(`/eleve/lecons/${id.lecon}`);
      await prete(page);
      await bouton(page, "Écouter la leçon").click();
      if (!local) await expect(page.getByText("Cet appareil n'a pas de voix en français.")).toBeVisible();
      await expect.poll(() => page.evaluate(() => (window as unknown as { dits: string[] }).dits)).toEqual(local ? ["Le tronc porte les branches.", "Les racines boivent l'eau."] : []);
      await page.context().close();
    }
  });

  test("un appui avant que la page soit prête n'est pas perdu", async ({ browser }) => {
    const page = await ouvrir(browser);
    // Une tablette lente : le code de la page arrive deux secondes après son texte.
    await page.route(/\/_next\/static\/.*\.js/, async (r) => {
      await new Promise((f) => setTimeout(f, 2000));
      await r.continue();
    });
    await page.goto(`/eleve/lecons/${id.lecon}`, { waitUntil: "commit" });
    await bouton(page, "Page suivante").click();
    await expect(page.getByText("Page 2 sur 2")).toBeVisible({ timeout: 15_000 });
    await page.goto("/eleve/reglages", { waitUntil: "commit" });
    // Un interrupteur ne peut pas garder l'appui : il montre qu'il n'est pas prêt.
    await expect(page.getByRole("switch", { name: /Sons des jeux/ })).toBeDisabled();
    await expect(page.getByRole("switch", { name: /Sons des jeux/ })).toBeEnabled({ timeout: 15_000 });
    await page.context().close();
  });

  test("26. le temps est fini : les îles se ferment, pas le devoir", async ({ browser }) => {
    await base(async (c) => {
      await c.query("insert into play_limits (student_id, school_day_minutes, weekend_minutes) values ($1, 30, 30)", [id.eleve]);
      await c.query("insert into play_time (student_id, day, activity, minutes) values ($1, (now() at time zone 'America/Toronto')::date, 'jeu', 30)", [id.eleve]);
    });
    const page = await ouvrir(browser);
    await page.goto("/eleve");
    await titre(page, "Ta maison va dormir");
    await expect(page.getByText("Tu as joué 30 minutes. Tout est enregistré.")).toBeVisible();
    await lien(page, "Faire mon devoir").click();
    await titre(page, "Trier la forêt");
    await expect(lien(page, "Jouer maintenant")).toBeVisible();
    await base((c) => c.query("delete from play_limits where student_id = $1", [id.eleve]));
    // S'il peut jouer, l'écran de pause le ramène aux îles.
    await page.goto("/eleve/pause");
    await page.waitForURL("**/eleve");
    await page.context().close();
  });

  test("aucune page de l'élève ne montre un prix, une offre, un courriel ou un chemin vers le paiement", async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await ouvrir(browser);
    const [vues, aVoir] = [new Set<string>(), ["/eleve", "/eleve/pause", "/eleve/bienvenue", "/eleve/reglages", "/eleve/defis/00000000-0000-7000-8000-000000000000", "/eleve/maison", "/eleve/nimporte-quoi"]];
    for (let chemin = aVoir.shift(); chemin; chemin = aVoir.shift()) {
      if (vues.has(chemin)) continue;
      vues.add(chemin);
      await page.goto(chemin);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const corps = await page.locator("body").innerText();
      expect(corps, chemin).not.toMatch(/\$|\d\s?€|abonne|\boffres?\b|tarif|paie|payer|gratuit|essai gratuit|@|Lou Z/i);
      const liens = await page.locator("a[href]").evaluateAll((l) => l.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
      for (const l of liens) {
        // Un élève ne sort jamais de son espace : ni site public, ni autre site.
        expect(l, `${chemin} mène à ${l}`).toMatch(/^\/eleve(?:[/?]|$)/);
        aVoir.push(l.split("?")[0]!);
      }
    }
    expect(vues.size).toBeGreaterThan(12);
    await page.context().close();
  });

  test("se déconnecte, et la session est vraiment fermée", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.goto("/eleve/reglages");
    await prete(page);
    await bouton(page, "Me déconnecter").click();
    await page.waitForURL("**/classe");
    await page.goto("/eleve/profil");
    await page.waitForURL("**/classe");
    await page.context().close();
  });
});

test.describe("un parent", () => {
  test.use({ storageState: session("famille") });
  test("26. voit l'écran de pause de son enfant, et pas celui d'un autre", async ({ page }) => {
    const naomi = await eleveDemo("Naomi", "K.");
    await page.goto(`/famille/enfants/${naomi}/temps`);
    await lien(page, "Voir l'écran").click();
    await titre(page, "Ta maison va dormir");
    await expect(page.getByText("C'est l'écran que verra Naomi.")).toBeVisible();
    await lien(page, "Revenir au temps de jeu").click();
    await page.waitForURL(`**/famille/enfants/${naomi}/temps`);
    const autre = await base(async (c) => (await c.query<{ id: string }>("select s.id from students s where not exists (select 1 from guardianships g join users u on u.id = g.user_id where g.student_id = s.id and u.email = 'nadia@exemple.ca') limit 1")).rows[0]!.id);
    expect((await page.goto(`/famille/enfants/${autre}/temps/ecran`))!.status()).toBe(404);
  });
});
