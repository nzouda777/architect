import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { base, oublierLesEssais } from "./aide/base";
import { auClavier, etroit, petiteClasse, tactile, tientDansLEcran, veilleur } from "./aide/enfants";
import { prete } from "./aide/prete";
import { entrerParCourriel } from "./aide/sessions";

// Les tournois : s'inscrire, jouer, la finale, le titre, et un score refusé que le parent conteste.
test.describe.configure({ mode: "serial" });
const k = petiteClasse("tournois");
const v = veilleur();
const [tournoi, ligue] = [randomUUID(), randomUUID()];
const nom = `Coupe ${k.marque}`;
const q = (s: string, x: unknown[] = []) => base((c) => c.query(s, x));
test.beforeAll(async () => {
  await k.creer();
  await q("insert into consents (student_id, scope, granted, version_id, signer_name) select $1, 'tournois', true, id, 'Parent' from consent_versions order by version desc limit 1", [k.id.milo]);
  await q("insert into tournaments (id, name, game_id, status, starts_at, ends_at, final_at) select $1, $2, id, 'ouvert', now() - interval '2 days', now() + interval '3 days', now() + interval '2 days' from games where owner_id is null and template_slug = 'quiz' order by created_at limit 1", [tournoi, nom]);
  await q("insert into leagues (id, tournament_id, grade) values ($1, $2, 4)", [ligue, tournoi]);
});
test.afterAll(async () => {
  await k.effacer();
  await q("delete from tournaments where id = $1", [tournoi]);
});
test.beforeEach(oublierLesEssais);
test.afterEach(v.finir);

const adresse = `/eleve/tournoi?tournoi=${tournoi}`;
const jouerFacile = async (p: Page, toucher: (b: ReturnType<Page["locator"]>) => Promise<void>) => {
  await toucher(p.getByRole("button", { name: "Commencer", exact: true }));
  await expect(p.locator("main button").first()).toBeVisible();
};

test("sans accord et avec accord : le même premier écran, puis « Rien pour l'instant » ou l'inscription", async ({ page, browser }) => {
  await k.entrer(page, "milo");
  await k.entrer(await (await browser.newContext()).newPage(), "lina");
  const milo = await v.ouvrir(browser, k.etats.milo, tactile);
  const lina = await v.ouvrir(browser, k.etats.lina, etroit);
  for (const p of [milo, lina]) {
    await p.goto("/eleve/tournoi");
    await prete(p);
    await expect(p.getByRole("heading", { level: 1, name: "Les tournois" })).toBeVisible();
    await tientDansLEcran(p);
  }
  expect(await lina.locator("main").innerText()).toBe(await milo.locator("main").innerText());
  await auClavier(lina, "Regarder s'il y a un tournoi");
  await expect(lina.getByText("Rien pour l'instant. Les îles t'attendent quand tu veux.")).toBeVisible();
  expect(await lina.locator("main").innerText()).not.toMatch(/accord|parent|permission/i);
  await milo.getByRole("button", { name: "Regarder s'il y a un tournoi" }).tap();
  await expect(milo.getByRole("heading", { level: 1, name: /^Tournoi : / })).toBeVisible();
  await milo.goto(adresse);
  await prete(milo);
  await expect(milo.getByText(`Ton nom de jeu : ${k.pseudos.milo}`, { exact: false })).toBeVisible();
  expect(await milo.locator("main").innerText()).not.toMatch(/Milo|Lina/);
  await tientDansLEcran(milo);
  await milo.getByRole("link", { name: "Jouer une partie de tournoi" }).tap();
  await prete(milo);
  await jouerFacile(milo, (b) => b.tap());
  await expect.poll(async () => (await q("select 1 from attempts where tournament_id = $1", [tournoi])).rowCount).toBe(1);
  await milo.context().close();
  await lina.context().close();
});

test("finale : « Je suis là », la salle s'ouvre toute seule, un seul essai, au clavier", async ({ browser }) => {
  test.setTimeout(90_000);
  await q("update tournament_entries set finalist = true where league_id = $1", [ligue]);
  const p = await v.ouvrir(browser, k.etats.milo);
  await p.goto(`/eleve/tournoi/finale?tournoi=${tournoi}`);
  await prete(p);
  await expect(p.getByText("1 finaliste, 0 déjà là")).toBeVisible();
  await auClavier(p, "Je suis là");
  await expect(p.getByText("1 finaliste, 1 déjà là")).toBeVisible();
  // Aucun chronomètre pour un enfant : une heure écrite.
  expect(await p.locator("main").innerText()).not.toMatch(/\d\d:\d\d/);
  await q("update tournaments set final_at = now() + interval '6 seconds' where id = $1", [tournoi]);
  await p.reload();
  await expect(p.getByRole("link", { name: "Commencer la finale" })).toBeVisible({ timeout: 25_000 });
  await p.setViewportSize(etroit.viewport);
  await tientDansLEcran(p);
  await auClavier(p, "Commencer la finale", "link");
  await prete(p);
  await jouerFacile(p, async () => auClavier(p, "Commencer"));
  await expect.poll(async () => (await q("select 1 from attempts where tournament_id = $1", [tournoi])).rowCount).toBe(2);
  // Le temps passe pendant qu'il est parti : à son retour, sa finale est jouée, avec ce qu'il a gagné.
  await q("update tournaments set final_at = now() - interval '10 minutes' where id = $1", [tournoi]);
  await q("update attempts set started_at = now() - interval '1 hour' where tournament_id = $1 and started_at = (select min(started_at) from attempts where tournament_id = $1)", [tournoi]);
  await q("update attempts set status = 'terminee', finished_at = now() where tournament_id = $1 and started_at = (select max(started_at) from attempts where tournament_id = $1)", [tournoi]);
  await p.goto(`/eleve/tournoi/finale?tournoi=${tournoi}`);
  await expect(p.getByText("Ta finale est jouée. Bravo pour ton parcours !")).toBeVisible();
  await expect(p.getByRole("link", { name: "Commencer la finale" })).toHaveCount(0);
  await p.context().close();
});

test("un score refusé : des mots doux pour l'enfant, une contestation pour le parent", async ({ page, browser }) => {
  const [e] = (await q("update tournament_entries set check_status = 'refuse' where league_id = $1 returning id", [ligue])).rows as { id: string }[];
  await q("insert into notifications (user_id, kind, title, dedupe_key) values ($1, 'ligue', 'Un score de tournoi n''a pas été retenu', $2)", [k.id.parent, `refus:${e!.id}:${k.id.parent}`]);
  const p = await v.ouvrir(browser, k.etats.milo, tactile);
  await p.goto(adresse);
  await expect(p.getByText("Tes points n'ont pas pu être comptés cette fois.")).toBeVisible();
  expect(await p.locator("main").innerText()).not.toMatch(/trich|triche|faute|sanction/i);
  await tientDansLEcran(p);
  await p.context().close();

  v.surveiller(page);
  await entrerParCourriel(page, k.courriels.parent, "famille");
  await page.goto("/famille");
  await page.getByRole("link", { name: "Voir le tournoi" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Les tournois de Milo" })).toBeVisible();
  await prete(page);
  await page.getByRole("button", { name: "Demander une nouvelle lecture" }).click();
  await expect(page.getByText("Écrivez au moins une phrase.")).toBeVisible();
  await page.getByLabel(/Dites-nous pourquoi/).fill("Milo joue à ce jeu depuis un an, il le connaît bien.");
  await page.getByRole("button", { name: "Demander une nouvelle lecture" }).click();
  await expect(page.getByText(/Votre demande est partie/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Demander une nouvelle lecture" })).toHaveCount(0);
  await page.setViewportSize(etroit.viewport);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("le titre donné s'affiche, à 390 et à 320 px", async ({ browser }) => {
  const p = await v.ouvrir(browser, k.etats.milo, tactile);
  await p.goto("/eleve/tournoi/titre");
  // Pas de titre : on revient au tournoi, sans un mot.
  await expect(p).toHaveURL(/\/eleve\/tournoi$/);
  const mois = new Intl.DateTimeFormat("fr-CA", { month: "long", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
  await q("insert into titles (student_id, tournament_id, label, period) values ($1, $2, $3, $4)", [k.id.milo, tournoi, `Médaille d'or : ${nom}`, mois]);
  await p.goto(adresse);
  await prete(p);
  await p.getByRole("link", { name: "Voir mon titre" }).tap();
  await expect(p.getByRole("heading", { level: 1, name: `Médaille d'or : ${nom}` })).toBeVisible();
  expect(await p.locator("main").innerText()).not.toMatch(/bourse|\$/);
  await tientDansLEcran(p);
  await p.setViewportSize(etroit.viewport);
  await tientDansLEcran(p);
  await p.context().close();
});
