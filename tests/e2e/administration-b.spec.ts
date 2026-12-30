import { expect, test, type Page } from "@playwright/test";
import { base } from "./aide/base";
import { courriels } from "./aide/courriels";
import { prete } from "./aide/prete";
import { session } from "./aide/sessions";

// Relire un contenu, régler et retirer un modèle, programmer un tournoi et vérifier un score, répondre à une demande, annoncer.
// Chaque parcours prépare sa propre ligne : il se rejoue sur la même base.

test.use({ storageState: session("admin") });
const erreurs: string[] = [];
test.beforeEach(({ page }) => {
  erreurs.length = 0;
  page.on("console", (m) => /Content Security Policy|hydrat/i.test(m.text()) && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
});
test.afterEach(() => expect(erreurs).toEqual([]));

const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const ouvrir = async (page: Page, chemin: string, h1: string | RegExp) => {
  await page.goto(chemin);
  await titre(page, h1);
  await prete(page);
};
const un = async <T>(sql: string, v: unknown[] = []) => (await base((c) => c.query(sql, v))).rows[0] as T;
const marque = () => Date.now().toString(36);

/** Un jeu de mots cachés partagé par une enseignante neuve. */
async function partage(etat: "en_attente" | "publie" = "en_attente") {
  const m = marque();
  const x = { titre: `Mots du lac ${m}`, courriel: `autrice.${m}@exemple.ca` };
  const r = await un<{ id: string }>(
    `with u as (insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Autrice Essai', $1, true, '{enseignant}') returning id),
       g as (insert into games (id, owner_id, template_slug, title, subject, grade, status) select gen_random_uuid(), id, 'mots', $2, 'francais', 4, 'pret' from u returning id, owner_id),
       v as (insert into game_versions (id, game_id, version, validated_by, validated_at) select gen_random_uuid(), id, 1, owner_id, now() from g returning id),
       i as (insert into game_items (id, game_version_id, position, prompt, answer) select gen_random_uuid(), v.id, n, p, to_jsonb(a) from v, (values (1, 'Je plonge pour manger', 'HUARD'), (2, 'Je suis bleu', 'LAC')) l(n, p, a))
     insert into library_items (id, game_id, shared_by, author_label, subject_label, status, submitted_at) select gen_random_uuid(), id, owner_id, 'Autrice E.', 'Français, 4e année', $3, now() from g returning id`,
    [x.courriel, x.titre, etat],
  );
  return { ...x, id: r.id };
}

test("relire au clavier : un avis, une correction demandée, l'auteur prévenu, puis la fiche fermée", async ({ page }) => {
  const c = await partage();
  await ouvrir(page, "/admin/contenus", "Contenus à valider");
  await page.getByLabel("Filtrer").fill(c.titre);
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: `Relire : ${c.titre}` }).click();
  await titre(page, `Relire « ${c.titre} »`);
  await prete(page);
  await expect(page.getByText("Autrice Essai")).toHaveCount(0);

  // Publier sans rien cocher ne passe pas.
  await page.getByRole("button", { name: "Publier dans la bibliothèque" }).click();
  await expect(page.getByText("Cochez les quatre points avant de publier.")).toBeVisible();
  await page.getByRole("button", { name: "Refuser" }).click();
  await expect(page.getByText("Écrivez à l'auteur ce qui est à revoir")).toBeVisible();

  const avis = page.getByLabel("Avis sur « LAC »");
  await avis.focus();
  await page.keyboard.press("T");
  await expect(avis).toHaveValue("vague");
  const case1 = page.getByRole("checkbox", { name: "Les faits sont exacts" });
  await case1.focus();
  await page.keyboard.press("Space");
  await expect(case1).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Commentaire pour l'auteur").fill("Un indice à préciser.");
  await page.getByRole("button", { name: "Demander une correction" }).focus();
  const depuis = Date.now();
  await page.keyboard.press("Enter");
  await expect(page.getByText("La demande de correction est enregistrée.")).toBeVisible();
  await expect(page.getByText(/^Correction demandée par Camille Tremblay/)).toBeVisible();
  await expect.poll(async () => (await courriels(c.courriel, depuis)).map((x) => x.texte).join()).toContain("« LAC » : Trop vague");
  await expect(page.getByRole("button", { name: "Refuser" })).toHaveCount(0);
  expect(await un("select status from library_items where id = $1", [c.id])).toEqual({ status: "correction" });
});

test("publier : la bibliothèque reçoit le jeu, et la seconde personne apprend que c'est fait", async ({ page, context }) => {
  const c = await partage();
  const autre = await context.newPage();
  await ouvrir(autre, `/admin/contenus/${c.id}`, `Relire « ${c.titre} »`);
  await ouvrir(page, `/admin/contenus/${c.id}`, `Relire « ${c.titre} »`);
  for (const p of [page, autre]) for (const x of await p.getByRole("checkbox").all()) await x.click();
  await page.getByRole("button", { name: "Publier dans la bibliothèque" }).click();
  await expect(page.getByText("C'est publié dans la bibliothèque.")).toBeVisible();
  await autre.getByRole("button", { name: "Publier dans la bibliothèque" }).click();
  await expect(autre.getByText("C'est déjà décidé par Camille Tremblay.")).toBeVisible();
  expect(await un("select count(*)::int as n from reviews where library_item_id = $1", [c.id])).toEqual({ n: 1 });
  await page.getByRole("link", { name: "Voir les autres contenus" }).click();
  await titre(page, "Contenus à valider");
});

test("régler un modèle, le mettre en service, revenir, puis le retirer partout et le remettre", async ({ page }) => {
  const enService = async () => (await un<{ id: string; version: number }>("select id, version from game_template_versions where template_slug = 'mots' and status = 'en_service'")) ;
  const avant = await enService();
  try {
    await ouvrir(page, "/admin/jeux", "Jeux et modèles");
    await page.getByRole("link", { name: "Trouver le mot", exact: true }).click();
    await titre(page, "Forêt des mots");
    await prete(page);
    await page.getByLabel("Nombre de mots").selectOption("12");
    await page.getByRole("switch", { name: "Mots en diagonale" }).click();
    await page.getByRole("button", { name: "Enregistrer un brouillon" }).click();
    await expect(page.getByText(/^Le brouillon de la version \d+ est enregistré\.$/)).toBeVisible();
    expect((await enService()).id).toBe(avant.id);
    await page.getByRole("button", { name: "Mettre en service" }).click();
    await expect(page.getByText(/^La version \d+ est en service\.$/)).toBeVisible();
    expect((await enService()).id).not.toBe(avant.id);
    await page.getByRole("button", { name: `Revenir à la version ${avant.version}`, exact: true }).click();
    await expect(page.getByText(`Modèle de jeu, version ${avant.version}`)).toBeVisible();
    expect((await enService()).id).toBe(avant.id);
    await expect(page.getByRole("link", { name: "Jouer" })).toHaveAttribute("href", "/jeux/mots");

    // « Frise » : aucun autre parcours ne s'en sert.
    await ouvrir(page, "/admin/jeux/frise", /./);
    await expect(page.getByText("Ce modèle n'a pas encore de réglage.")).toBeVisible();
    await page.getByRole("button", { name: "Désactiver le modèle" }).click();
    await page.getByLabel("Motif, inscrit au journal").fill("Essai du parcours");
    await page.getByRole("button", { name: "Désactiver le modèle" }).click();
    await expect(page.getByText("Ce modèle est désactivé : ses jeux")).toBeVisible();
    await page.getByRole("button", { name: "Réactiver le modèle" }).click();
    await page.getByLabel("Motif, inscrit au journal").fill("Fin de l'essai");
    await page.getByRole("button", { name: "Réactiver le modèle" }).click();
    await expect(page.getByText("Ce modèle est désactivé : ses jeux")).toHaveCount(0);
  } finally {
    await base(async (c) => {
      await c.query("update game_templates set status = 'actif' where slug = 'frise'");
      await c.query("update game_template_versions set status = 'retiree' where template_slug = 'mots' and status = 'en_service' and id <> $1", [avant.id]);
      await c.query("update game_template_versions set status = 'en_service' where id = $1", [avant.id]);
      await c.query("delete from game_template_versions where template_slug = 'mots' and version > $1", [avant.version]);
    });
  }
});

test("programmer un tournoi : la bourse est bloquée, une date fausse se dit, puis il est dans la liste", async ({ page }) => {
  const nom = `Tournoi du parcours ${marque()}`;
  try {
    await ouvrir(page, "/admin/tournois", "Tournois");
    await page.getByRole("link", { name: "Créer un tournoi" }).click();
    await titre(page, "Créer un tournoi");
    await prete(page);
    await page.getByRole("button", { name: /^Bourse/ }).click();
    await expect(page.getByText("Impossible de lancer.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Programmer le tournoi" })).toHaveCount(0);
    // Entrée dans un champ ne contourne pas le bouton absent.
    await page.getByRole("textbox", { name: "Nom" }).fill(nom);
    await page.getByRole("textbox", { name: "Nom" }).press("Enter");
    expect(await un("select count(*)::int as n from tournaments where name = $1", [nom])).toEqual({ n: 0 });
    await page.getByRole("button", { name: /^Badge et titre/ }).click();
    await page.getByRole("checkbox", { name: "Pseudos seulement" }).click();
    await expect(page.getByText("ils sont toujours en service")).toBeVisible();
    const finale = await page.getByLabel("Finale").inputValue();
    await page.getByLabel("Finale").fill("31 février 2027");
    await page.getByRole("button", { name: "Programmer le tournoi" }).click();
    await expect(page.getByText("Écrivez une date comme « 4 janvier 2027 ».")).toBeVisible();
    await page.getByLabel("Finale").fill(finale);
    await page.getByRole("button", { name: "Programmer le tournoi" }).click();
    await page.waitForURL("**/admin/tournois");
    await expect(page.getByRole("row", { name: new RegExp(nom) })).toContainText("Pas encore commencé");
    await page.getByRole("link", { name: `Ouvrir : ${nom}` }).click();
    await titre(page, nom);
    await expect(page.getByText("Aucun score à vérifier pour le moment.")).toBeVisible();
  } finally {
    await base((c) => c.query("delete from tournaments where name = $1", [nom]));
  }
});

test("vérifier un score : un motif, une décision, et le refus se lève", async ({ page }) => {
  const nom = `Scores du parcours ${marque()}`;
  try {
    // Un élève dont le parent a accepté les tournois : la base refuse les autres.
    const { id } = await un<{ id: string }>(
      `with x as (insert into tournaments (id, name, game_id, status, starts_at, ends_at) select gen_random_uuid(), $1, id, 'ouvert', now() - interval '3 days', now() + interval '3 days' from games where owner_id is null and template_slug = 'mots' limit 1 returning id),
         s as (select s.id, s.grade from students s where (select c.granted from consents c where c.student_id = s.id and c.scope = 'tournois' order by c.signed_at desc, c.id desc limit 1) order by s.id limit 1),
         l as (insert into leagues (id, tournament_id, grade) select gen_random_uuid(), x.id, s.grade from x, s returning id),
         e as (insert into tournament_entries (id, league_id, student_id, pseudo, check_status, check_reason) select gen_random_uuid(), l.id, s.id, 'Huard sage', 'a_verifier', 'double_compte' from l, s)
       select id from x`,
      [nom],
    );
    await ouvrir(page, `/admin/tournois/${id}`, nom);
    await expect(page.getByText("double compte possible")).toBeVisible();
    for (const [geste, dit, etat] of [["Refuser Huard sage", "Le score est refusé.", "refuse"], ["Lever le refus de Huard sage", "Le score est accepté.", "ok"]] as const) {
      await page.getByRole("button", { name: geste }).click();
      await page.getByRole("button", { name: geste }).last().click();
      await expect(page.getByText("Écrivez un motif de trois lettres ou plus.")).toBeVisible();
      await page.getByLabel("Motif, inscrit au journal").fill("Parties regardées");
      await page.getByRole("button", { name: geste }).last().click();
      await expect(page.getByText(dit).first()).toBeVisible();
      await expect.poll(() => un("select e.check_status as s from tournament_entries e join leagues l on l.id = e.league_id where l.tournament_id = $1", [id])).toEqual({ s: etat });
    }
  } finally {
    await base((c) => c.query("delete from tournaments where name = $1", [nom]));
  }
});

test("répondre à une demande, la clore, la retrouver et la rouvrir", async ({ page }) => {
  const m = marque();
  const [sujet, courriel] = [`Question ${m}`, `parent.${m}@exemple.ca`];
  const { id } = await un<{ id: string }>("with s as (insert into support_tickets (id, contact_name, contact_email, contact_role, subject) values (gen_random_uuid(), 'Parent Essai', $1, 'parent', $2) returning id), t as (insert into support_messages (id, ticket_id, body) select gen_random_uuid(), id, 'Bonjour, comment faire ?' from s) select id from s", [courriel, sujet]);
  await ouvrir(page, "/admin/support", "Support");
  await page.getByRole("link", { name: new RegExp(sujet) }).click();
  await expect(page.getByRole("heading", { level: 2, name: sujet })).toBeVisible();
  // L'adresse porte un identifiant, jamais la personne.
  expect(decodeURIComponent(page.url())).not.toMatch(/exemple\.ca|Parent|Question/);
  // Sans compte, il n'y a pas de fiche à ouvrir.
  await expect(page.getByRole("link", { name: "Voir la fiche" })).toHaveCount(0);
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("Écrivez votre réponse.")).toBeVisible();
  const depuis = Date.now();
  await page.getByLabel("Réponse").fill("Bonjour, ouvrez la page Aide.");
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(page.getByText("Votre réponse est gardée ici et part par courriel.")).toBeVisible();
  await expect(page.getByLabel("Réponse")).toHaveValue("");
  await expect(page.getByText("Bonjour, ouvrez la page Aide.")).toBeVisible();
  await expect.poll(async () => (await courriels(courriel, depuis)).length).toBe(1);
  await page.getByRole("button", { name: "Clore" }).click();
  await expect(page.getByRole("button", { name: "Rouvrir la demande" })).toBeVisible();
  await page.getByRole("link", { name: "Voir les demandes closes" }).click();
  await page.getByRole("link", { name: new RegExp(sujet) }).click();
  await page.getByRole("button", { name: "Rouvrir la demande" }).click();
  await expect(page.getByRole("button", { name: "Clore" })).toBeVisible();
  await base((c) => c.query("delete from support_tickets where id = $1", [id]));
});

test("annoncer : jamais de vente aux élèves, puis une annonce programmée et retirée", async ({ page }) => {
  const message = `Pause d'entretien ${marque()}`;
  await ouvrir(page, "/admin/annonces", "Annonces");
  await page.getByLabel("Message").fill("Rabais de janvier sur l'abonnement");
  await page.getByRole("checkbox", { name: "Élèves" }).click();
  await page.getByRole("button", { name: "Programmer" }).click();
  await expect(page.getByText("elle ne peut pas viser les élèves")).toBeVisible();
  expect(await un("select count(*)::int as n from announcements where message like 'Rabais%'")).toEqual({ n: 0 });
  await page.getByLabel("Message").fill(message);
  await page.getByRole("button", { name: "Programmer" }).click();
  await expect(page.getByText("L'annonce est programmée.")).toBeVisible();
  expect(await un("select audiences, status from announcements where message = $1", [message])).toEqual({ audiences: ["enseignants", "parents", "ecoles", "eleves"], status: "programmee" });
  const ligne = page.locator("div").filter({ has: page.getByText(message, { exact: true }) }).filter({ has: page.getByRole("button", { name: "Retirer" }) }).last();
  await ligne.getByRole("button", { name: "Retirer" }).click();
  await page.getByRole("button", { name: "Oui, retirer" }).click();
  await expect(page.getByText(message, { exact: true })).toHaveCount(0);
  expect(await un("select status from announcements where message = $1", [message])).toEqual({ status: "retiree" });
});

test("chaque écran tient à 320 px, et un identifiant inconnu ne dit rien", async ({ page }) => {
  const c = await partage("publie");
  const tournoi = await un<{ id: string }>("select id from tournaments where class_id is null and name = 'Trouver le mot'");
  await page.setViewportSize({ width: 320, height: 700 });
  for (const chemin of ["contenus", `contenus/${c.id}`, "jeux", "jeux/mots", "jeux/quiz", "tournois", "tournois/nouveau", `tournois/${tournoi.id}`, "support", "annonces"]) {
    await page.goto(`/admin/${chemin}`);
    await expect(page.getByRole("heading", { level: 1 }), chemin).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), chemin).toBeLessThanOrEqual(320);
  }
  for (const chemin of ["contenus/00000000-0000-7000-8000-000000000000", "jeux/inconnu", "tournois/00000000-0000-7000-8000-000000000000"]) {
    await page.goto(`/admin/${chemin}`);
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/Relire|Forêt|Tournoi/);
  }
});
