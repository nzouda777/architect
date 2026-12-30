import { expect, test, type Page } from "@playwright/test";
import { base, eleveDemo, oublierLesEssais } from "./aide/base";
import { courriels } from "./aide/courriels";
import { attendreMonTour } from "./aide/tour";
import { pageLente } from "./aide/lente";
import { prete } from "./aide/prete";
import { entrerParCourriel, session } from "./aide/sessions";

// Parcours 7 (côté enseignant), 27, 29, 31, 32, 33 et 35 de docs/flows.md. Tout passe par les vrais écrans.
// Ce qui est créé dans la classe de démonstration est effacé à la fin.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const lien = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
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

const uneLigne = async <T extends object>(sql: string, valeurs: unknown[] = []) => base(async (c) => (await c.query<T>(sql, valeurs)).rows[0]!);
const quatreA = async () => (await uneLigne<{ id: string }>("select c.id from classes c join class_teachers ct on ct.class_id = c.id join users u on u.id = ct.user_id where c.name = '4e A' and u.email = 'melanie.gagnon@exemple.ca'")).id;
const sansImprimer = (page: Page) => page.addInitScript(() => (window.print = () => void ((window as unknown as { imprime: number }).imprime = ((window as unknown as { imprime?: number }).imprime ?? 0) + 1)));
const imprime = (page: Page) => page.evaluate(() => (window as unknown as { imprime?: number }).imprime ?? 0);

test.describe("première visite d'un enseignant", () => {
  test.describe.configure({ mode: "serial" });
  const courriel = `prof.${Date.now().toString(36)}@exemple.ca`;
  test.beforeAll(() => base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Alex Roy', $1, true, '{enseignant}')", [courriel])));
  test.afterAll(() =>
    base(async (c) => {
      await c.query("delete from students where created_by = (select id from users where email = $1)", [courriel]);
      await c.query("delete from classes where created_by = (select id from users where email = $1)", [courriel]);
    }),
  );

  test("27. la leçon préparée est là ; une classe, une liste vérifiée, des cartes, puis 7. l'accord du parent", async ({ page }) => {
    test.setTimeout(90_000);
    await sansImprimer(page);
    await page.goto("/connexion");
    await page.evaluate(() => localStorage.setItem("architect.preparation", JSON.stringify({ niveau: "5", province: "ON", lecon: "Le castor bâtit des barrages.", le: Date.now() })));
    await entrerParCourriel(page, courriel);
    await titre(page, "Bienvenue Alex");
    await expect(page.getByLabel("Ma leçon")).toHaveValue("Le castor bâtit des barrages.");
    await page.reload();
    await expect(page.getByLabel("Ma leçon")).toHaveValue("Le castor bâtit des barrages.");

    await lien(page, "Créer ma classe").click();
    await titre(page, "Créer une classe");
    // Le niveau et la province de l'inscription ne sont pas redemandés.
    await expect(page.getByLabel("Programme suivi")).toHaveValue("ON");
    await bouton(page, "Créer la classe").click();
    await expect(page.getByLabel("Nom de la classe")).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByLabel("Programme suivi")).toHaveValue("ON");
    await page.getByLabel("Nom de la classe").fill("5e C");
    await bouton(page, "Créer la classe").click();
    await titre(page, "Ajouter des élèves à 5e C");

    await page.getByLabel("Un élève par ligne").fill("Aïcha Bergeron\nZoé T.\nZoé T.");
    await bouton(page, "Ajouter les élèves").click();
    await expect(page.getByText("Rien n'est encore enregistré.")).toBeVisible();
    await expect(page.getByText("Bergeron")).toHaveCount(0);
    await bouton(page, "Ajouter 2 élèves").click();
    await titre(page, "Cartes d'accès de 5e C");
    await bouton(page, "Imprimer les 2 cartes").click();
    await expect.poll(() => imprime(page)).toBe(1);
    await expect(page.getByText(/Ces codes sont neufs/)).toBeVisible();
    // Une seconde impression annule la première : on prévient d'abord.
    await page.reload();
    await bouton(page, "Imprimer les 2 cartes").click();
    await expect(page.getByText(/cartes existent déjà/)).toBeVisible();
    expect(await imprime(page)).toBe(0);

    await lien(page, "Voir les accords").click();
    await oublierLesEssais();
    const parent = `parent.${Date.now().toString(36)}@exemple.ca`;
    await bouton(page, "Écrire au parent de Aïcha").click();
    await page.getByLabel("Courriel du parent").fill(parent);
    const debut = Date.now();
    await bouton(page, "Envoyer la demande").click();
    await expect(page.getByText("Demande envoyée pour Aïcha.")).toBeVisible();
    await expect.poll(async () => (await courriels(parent, debut)).length).toBe(1);
    // Zoé, par le papier : l'écran prévient, puis une feuille sort.
    await bouton(page, "Imprimer les demandes").click();
    const avant = await imprime(page);
    await bouton(page, /^Imprimer \d+ feuille/).click();
    await expect.poll(() => imprime(page)).toBe(avant + 1);
    // Tout de suite après, une relance ne part pas : le parent n'est pas harcelé.
    const relance = bouton(page, /^Relancer/);
    if (await relance.isVisible()) await relance.click();
    await page.waitForTimeout(500);
    expect((await courriels(parent, debut)).length).toBe(1);
  });

  test("27. un fichier : une erreur claire, puis la bonne lecture", async ({ page }) => {
    await entrerParCourriel(page, courriel);
    const { id } = await uneLigne<{ id: string }>("select id from classes where created_by = (select id from users where email = $1)", [courriel]);
    await page.goto("/enseignant/defis");
    await expect(page.getByText("Aucun défi pour l'instant")).toBeVisible();
    await page.goto(`/enseignant/classes/${id}/eleves`);
    await page.getByText("Fichier Excel", { exact: true }).click();
    const champ = page.locator("input[type=file]");
    await champ.setInputFiles({ name: "a.csv", mimeType: "text/csv", buffer: Buffer.from("Classe;Note\n5;12") });
    await bouton(page, "Ajouter les élèves").click();
    await expect(page.getByText(/Aucune colonne « Prénom »/)).toBeVisible();
    await champ.setInputFiles({ name: "a.csv", mimeType: "text/csv", buffer: Buffer.from("Prénom;Nom\nHugo;Lavoie") });
    await bouton(page, "Ajouter les élèves").click();
    await expect(page.getByText("Hugo", { exact: true })).toBeVisible();
    await expect(page.getByText("Lavoie")).toHaveCount(0);
    await bouton(page, "Corriger la liste").click();
    await bouton(page, "Google Classroom").click();
    await expect(page.getByText(/n'est pas encore ouvert/)).toBeVisible();
  });
});

test.describe("dans la classe 4e A", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: session("enseignant") });
  let depart: Date;
  let rendre: () => Promise<void>;
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    rendre = await attendreMonTour();
    depart = (await uneLigne<{ n: Date }>("select now() as n")).n;
    await oublierLesEssais();
  });
  test.afterAll(async () => {
    await base(async (c) => {
      const moi = "(select id from users where email = 'melanie.gagnon@exemple.ca')";
      await c.query(`delete from board_sessions where host_id = ${moi} and created_at >= $1`, [depart]);
      await c.query(`delete from notifications where created_at >= $1 and student_id is not null`, [depart]);
      await c.query(`delete from tournaments where created_by = ${moi} and created_at >= $1`, [depart]);
      await c.query(`delete from assignments where created_by = ${moi} and created_at >= $1`, [depart]);
      await c.query(`delete from teacher_notes where author_id = ${moi} and body = 'Note du test'`);
    });
    await rendre();
  });

  test("29. un exercice adapté en un geste ; une seconde fois, il existe déjà", async ({ page }) => {
    await page.goto(`/enseignant/classes/${await quatreA()}`);
    await titre(page, "4e A");
    await bouton(page, "Envoyer au groupe").click();
    await expect(page.getByText("Défi donné à 6 élèves.")).toBeVisible();
    await lien(page, "Voir le défi").click();
    await expect(page.getByText(/sur 6|personne n'a encore fini/)).toBeVisible();
    await page.goto("/enseignant/suivi");
    await page.getByRole("button", { name: "Jacob L." }).click();
    await bouton(page, "Donner un jeu adapté").click();
    await expect(page.getByText(/a déjà ce défi en cours/)).toBeVisible();
  });

  test("31. donner un défi, le corriger au clavier, le supprimer, annuler", async ({ page }) => {
    await page.goto("/enseignant/defis");
    await lien(page, "Donner un défi").first().click();
    await titre(page, "Donner un défi");
    const jeux = page.getByRole("combobox", { name: "Le jeu" });
    await jeux.selectOption({ label: "Pont des phrases" });
    await bouton(page, /Quelques élèves/).focus();
    await page.keyboard.press("Space");
    await page.getByLabel("À rendre avant le").fill("bientôt");
    await page.getByLabel("À rendre avant le").press("Enter");
    await expect(page.getByText(/Écrivez une date et une heure/)).toBeVisible();
    // Rien n'est perdu après l'erreur, la liste comprise.
    await expect(jeux.locator("option:checked")).toHaveText("Pont des phrases");
    await page.getByLabel("À rendre avant le").fill("22 janvier 2027, 15 h");
    await bouton(page, "Donner ce défi").click();
    await expect(page.getByText("Choisissez au moins un élève.")).toBeVisible();
    await page.getByRole("checkbox", { name: "Naomi K." }).check();
    await bouton(page, "Donner ce défi").click();
    await titre(page, "Le défi est donné à 1 élève");
    await expect(page.getByText("22 janvier, 15 h")).toBeVisible();
    const id = /defis\/([\w-]+)\/donne/.exec(page.url())![1]!;

    await page.goto(`/enseignant/defis/nouveau?defi=${id}`);
    await titre(page, "Modifier le défi");
    await bouton(page, "Supprimer ce défi").click();
    await page.waitForURL(/defis\?supprime=/);
    await bouton(page, /Annuler/).click();
    await expect.poll(async () => (await uneLigne<{ d: Date | null }>("select deleted_at as d from assignments where id = $1", [id])).d).toBeNull();
  });

  test("32. la fiche garde une note privée et prépare un message", async ({ page }) => {
    await page.goto(`/enseignant/eleves/${await eleveDemo("Naomi", "K.")}`);
    await titre(page, "Naomi K.");
    await prete(page);
    await page.getByRole("textbox").fill("Note du test");
    await bouton(page, /^Enregistrer/).click();
    await expect.poll(async () => (await uneLigne<{ n: string }>("select count(*) as n from teacher_notes where body = 'Note du test'")).n).toBe("1");
    await page.reload();
    await expect(page.getByRole("textbox")).toHaveValue("Note du test");
    await expect(lien(page, /[Mm]essage|[ÉéEe]crire/).filter({ hasText: /parent|message/i }).last()).toHaveAttribute("href", /\/enseignant\/messages\?eleve=/);
  });

  test("33. jouer au tableau, au clavier, puis reprendre où on s'est arrêté", async ({ page }) => {
    const { id } = await uneLigne<{ id: string }>("select id from assignments where title = 'Trier les états de l''eau' and status = 'ouvert'");
    await page.goto(`/enseignant/tableau/${id}`);
    await expect(page.getByText("Question 1 sur 10")).toBeVisible();
    await bouton(page, "Montrer la réponse").focus();
    await page.keyboard.press("Enter");
    await titre(page, /^C’est .+ !$/);
    await page.getByText("La moitié", { exact: true }).click();
    await bouton(page, "Question suivante").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Question 2 sur 10")).toBeVisible();
    await expect.poll(async () => (await uneLigne<{ n: string }>("select count(*) as n from board_sessions where assignment_id = $1 and estimates = '{\"1\":\"moitie\"}'", [id])).n).toBe("1");
    await page.reload();
    await expect(page.getByText("Question 2 sur 10")).toBeVisible();
  });

  test("35. corriger un travail : rien ne part sans un avis et un mot", async ({ page }) => {
    const classe = await quatreA();
    const naomi = await eleveDemo("Naomi", "K.");
    const id = await base(async (c) => {
      const defi = (await c.query<{ id: string }>("insert into assignments (id, class_id, created_by, title, kind, status, opens_at, instructions) values (gen_random_uuid(), $1, (select id from users where email = 'melanie.gagnon@exemple.ca'), 'Texte du test', 'texte', 'ouvert', now(), 'Écris.') returning id", [classe])).rows[0]!.id;
      await c.query("insert into assignment_targets (id, assignment_id, class_id, student_id, completed_at) values (gen_random_uuid(), $1, $2, $3, now())", [defi, classe, naomi]);
      return (await c.query<{ id: string }>("insert into submissions (id, assignment_id, class_id, student_id, body) values (gen_random_uuid(), $1, $2, $3, 'Il y a un lac.') returning id", [defi, classe, naomi])).rows[0]!.id;
    });
    await page.goto(`/enseignant/travaux/${id}`);
    await titre(page, "Texte du test");
    await expect(page.getByText(/Suggestion de l'IA/)).toHaveCount(0);
    await bouton(page, /^Envoyer/).click();
    await expect(page.getByText(/Choisissez un avis/)).toBeVisible();
    await page.getByRole("group", { name: "Idées" }).getByText("Très bien").click();
    await page.getByRole("group", { name: /^Phrases/ }).getByText("Bien", { exact: true }).click();
    await page.getByLabel("Votre mot pour Naomi").fill("Belle idée, ce lac.");
    await bouton(page, /^Envoyer/).click();
    await expect(page.getByText("Tous les travaux sont lus.")).toBeVisible();
    expect(await uneLigne("select f.ideas, f.sentences, f.message, s.status from feedback f join submissions s on s.id = f.submission_id where s.id = $1", [id])).toEqual({ ideas: "tres_bien", sentences: "bien", message: "Belle idée, ce lac.", status: "corrige" });
  });

  test("page lente : une note et des choix faits trop tôt sont enregistrés, une seule fois", async ({ page }) => {
    const envois: string[] = [];
    page.on("request", (r) => r.method() === "POST" && envois.push(r.url()));
    const eleve = await eleveDemo("Naomi", "K.");
    // Une note existe déjà : en prenant la page, React remettrait l'ancienne.
    await base((c) => c.query("insert into teacher_notes (author_id, student_id, body) select id, $1, 'Ancienne note' from users where email = 'melanie.gagnon@exemple.ca' on conflict (author_id, student_id) do update set body = 'Ancienne note'", [eleve]));
    let laisser = await pageLente(page, `/enseignant/eleves/${eleve}`);
    await page.getByRole("textbox").fill("Note tapée trop tôt");
    await bouton(page, /^Enregistrer/).click();
    await expect(page.getByRole("status").filter({ hasText: "finit de se charger" })).toBeVisible();
    expect(envois).toEqual([]);
    laisser();
    await expect.poll(async () => (await uneLigne<{ n: string }>("select count(*) as n from teacher_notes where body = 'Note tapée trop tôt'")).n).toBe("1");
    await expect(page.getByText("finit de se charger")).toHaveCount(0);
    await expect(page.getByRole("textbox")).toHaveValue("Note tapée trop tôt");
    expect(envois).toHaveLength(1);

    // Une liste et un nom, changés trop tôt.
    laisser = await pageLente(page, "/enseignant/classes/nouvelle");
    await page.getByLabel("Programme suivi").selectOption("ON");
    await page.getByLabel("Nom de la classe").fill("Classe lente");
    laisser();
    await prete(page);
    await page.waitForTimeout(500);
    await expect(page.getByLabel("Programme suivi")).toHaveValue("ON");
    await expect(page.getByLabel("Nom de la classe")).toHaveValue("Classe lente");

    // Deux interrupteurs touchés, puis l'envoi : jamais l'ancien choix.
    laisser = await pageLente(page, "/enseignant/organiser");
    const [un, deux] = [page.getByRole("switch").nth(0), page.getByRole("switch").nth(2)];
    const avant = [await un.getAttribute("aria-checked"), await deux.getAttribute("aria-checked")];
    await un.click();
    await deux.click();
    await bouton(page, /^Enregistrer/).click();
    laisser();
    await page.waitForURL((u) => u.pathname === "/enseignant");
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.goto("/enseignant/organiser");
    await prete(page);
    const inverse = (x: string | null) => (x === "true" ? "false" : "true");
    expect([await un.getAttribute("aria-checked"), await deux.getAttribute("aria-checked")]).toEqual(avant.map(inverse));
    await un.click();
    await deux.click();
    await bouton(page, /^Enregistrer/).click();
    await page.waitForURL((u) => u.pathname === "/enseignant");
  });

  test("organiser l'accueil, puis tout remettre", async ({ page }) => {
    await page.goto("/enseignant/organiser");
    const nouveautes = page.getByRole("switch").last();
    await nouveautes.click();
    await bouton(page, /^Enregistrer/).click();
    await page.waitForURL("**/enseignant");
    await page.goto("/enseignant/organiser");
    await expect(page.getByRole("switch").last()).toBeChecked();
    await page.getByRole("switch").last().click();
    await bouton(page, /^Enregistrer/).click();
    await page.waitForURL("**/enseignant");
  });

  test("un formulaire envoyé avant que la page soit prête ne met rien dans l'adresse", async ({ request }) => {
    const classe = await quatreA();
    for (const a of ["organiser", "classes/nouvelle", `classes/${classe}`, `classes/${classe}/eleves`, `eleves/${await eleveDemo("Naomi", "K.")}`, "defis/nouveau", "suivi", "tournois/nouveau"]) {
      const formulaires = (await (await request.get(`/enseignant/${a}`)).text()).match(/<form[^>]*>/g) ?? [];
      expect(formulaires.length, a).toBeGreaterThan(0);
      expect(formulaires.filter((f) => !/method="post"/i.test(f)), a).toEqual([]);
    }
  });

  test("chaque lien de mes écrans mène à une adresse connue, et aucun ne déborde à 320 px", async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 700 });
    const classe = await quatreA();
    const { id: defi } = await uneLigne<{ id: string }>("select id from assignments where title = 'Trier les états de l''eau' and status = 'ouvert'");
    const { id: travail } = await uneLigne<{ id: string }>("select id from submissions where status = 'rendu' limit 1");
    const miens = ["", "/organiser", "/classes/nouvelle", `/classes/${classe}`, `/classes/${classe}/eleves`, `/classes/${classe}/cartes`, `/eleves/${await eleveDemo("Naomi", "K.")}`, "/defis", "/defis/nouveau", `/defis/${defi}`, `/defis/${defi}/donne`, `/tableau/${defi}`, `/travaux/${travail}`, "/suivi", "/tournois/nouveau"].map((x) => `/enseignant${x}`);
    const vus = new Set<string>();
    for (const adresse of miens) {
      await page.goto(adresse);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Rien n'est perdu.")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), adresse).toBeLessThanOrEqual(0);
      for (const h of await page.locator("a[href]").evaluateAll((l) => l.map((a) => a.getAttribute("href") ?? ""))) vus.add(h.split("#")[0]!);
    }
    const absents: string[] = [];
    for (const h of vus) if (h.startsWith("/") && (await request.get(h, { maxRedirects: 0 })).status() === 404) absents.push(h.replace(/[0-9a-f-]{36}/g, "[id]"));
    // Écrans d'autres lots, pas encore construits. Tout autre lien mort fait échouer le test.
    const autres = /^\/enseignant\/(cours|bibliotheque|planification|materiel|messages|recherche|compte|exporter|abonnement|studio)|^\/studio|^\/etat/;
    test.info().annotations.push({ type: "liens d'autres lots", description: [...new Set(absents)].join(" ") });
    console.log("Liens vers d'autres lots :", [...new Set(absents)].sort().join(" "));
    expect(absents.filter((h) => !autres.test(h))).toEqual([]);
  });
});
