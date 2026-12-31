import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { base, eleveDemo, oublierLesEssais } from "./aide/base";
import { courriels, lienRecu } from "./aide/courriels";
import { attendreMonTour } from "./aide/tour";
import { prete } from "./aide/prete";
import { entrerParCourriel, session } from "./aide/sessions";

// Parcours 10, 28 (fin), 29, 30, 32, 34 (côté enseignant) et 36 de docs/flows.md. Tout passe par les vrais écrans.
// Ce qui est créé dans la classe de démonstration est effacé à la fin.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const lien = (page: Page, name: string | RegExp) => page.getByRole("link", { name });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const violations: string[] = [];
test.beforeEach(({ page }) => {
  violations.length = 0;
  page.on("console", (m) => /Content Security Policy|Hydration|hydrat/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
  const aller = page.goto.bind(page);
  page.goto = async (...a) => {
    const r = await aller(...a);
    await prete(page);
    return r;
  };
});
test.afterEach(() => expect(violations).toEqual([]));

const uneLigne = async <T extends object>(sql: string, valeurs: unknown[] = []) => base(async (c) => (await c.query<T>(sql, valeurs)).rows[0]!);
const sansImprimer = (page: Page) => page.addInitScript(() => (window.print = () => void ((window as unknown as { imprime: number }).imprime = ((window as unknown as { imprime?: number }).imprime ?? 0) + 1)));
const imprime = (page: Page) => page.evaluate(() => (window as unknown as { imprime?: number }).imprime ?? 0);
const marque = Date.now().toString(36);
const melanie = "(select id from users where email = 'melanie.gagnon@exemple.ca')";

test.describe("Mélanie", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: session("enseignant") });
  let rendre: () => Promise<void>;
  test.beforeAll(async () => {
    test.setTimeout(120_000);
    rendre = await attendreMonTour();
    await oublierLesEssais();
  });
  test.afterAll(async () => {
    await base(async (c) => {
      await c.query(`delete from assignments where game_id in (select id from games where title like $1)`, [`%${marque}%`]);
      await c.query(`delete from games where title like $1`, [`%${marque}%`]);
      await c.query(`delete from plan_items where title like $1`, [`%${marque}%`]);
      await c.query(`delete from messages where body like $1`, [`%${marque}%`]);
    });
    await rendre();
  });

  test("28. le studio, au clavier : un jeu à la main, imprimé puis donné", async ({ page }) => {
    await sansImprimer(page);
    await page.goto("/enseignant");
    await lien(page, "Studio de jeux").click();
    await titre(page, "Créer un jeu");
    await bouton(page, /Donner à/).click();
    await expect(page.getByText("Donnez un titre", { exact: false }).first()).toBeVisible();
    await page.getByLabel("Titre du jeu").fill(`Métiers ${marque}`);
    const mots = page.getByRole("textbox", { name: "Mot", exact: true });
    const indices = page.getByRole("textbox", { name: "Indice", exact: true });
    await expect(mots).toHaveCount(4);
    for (const [i, m] of ["maçon", "peintre", "plombier", "menuisier"].entries()) {
      await mots.nth(i).fill(m);
      await indices.nth(i).fill(`Indice ${i + 1}`);
    }
    await bouton(page, "Ajouter un mot").focus();
    await page.keyboard.press("Enter");
    await expect(mots.nth(4)).toBeFocused();
    await page.keyboard.type("maçon");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Encore");
    await bouton(page, /Donner à/).click();
    await expect(page.locator("[aria-invalid=true]")).toHaveCount(1);
    await mots.nth(4).fill("soudeur");
    await bouton(page, "Imprimer la version papier").click();
    await expect.poll(() => imprime(page)).toBe(1);
    await bouton(page, /Donner à 4e A/).click();
    await titre(page, "Donner un défi");
    await expect(page.getByRole("combobox", { name: "Le jeu" }).locator("option:checked")).toHaveText(`Métiers ${marque}`);
    // Le quota de l'IA n'a pas bougé : ce jeu est fait à la main.
    expect((await uneLigne<{ o: string }>("select origin as o from games where title = $1", [`Métiers ${marque}`])).o).toBe("manuel");
  });

  test("34. partager, attendre la relecture, corriger, puis le trouver dans la bibliothèque", async ({ page }) => {
    await page.goto("/enseignant/bibliotheque");
    await lien(page, "Partager un de mes jeux").click();
    await titre(page, "Partager un jeu");
    await page.getByLabel("Quel jeu ?").selectOption({ label: `Métiers ${marque}` });
    await page.getByLabel("À quoi sert-il ?").fill("Réviser les métiers.");
    await bouton(page, "Envoyer à la relecture").click();
    await expect(page.getByText("Cochez les deux cases", { exact: false })).toBeVisible();
    await expect(page.getByLabel("À quoi sert-il ?")).toHaveValue("Réviser les métiers.");
    await page.getByText("J’ai écrit ce contenu", { exact: false }).click();
    await page.getByText("Il ne contient aucun renseignement", { exact: false }).click();
    await bouton(page, "Anonyme").click();
    await bouton(page, "Envoyer à la relecture").click();
    await page.waitForURL(/partage=ok/);
    await expect(page.getByText("Votre jeu est parti à la relecture", { exact: false })).toBeVisible();
    await page.getByLabel("Chercher").fill(marque);
    await expect(page.getByText("Aucun jeu trouvé")).toBeVisible();

    await base((c) => c.query("update library_items set status = 'publie', published_at = now() where game_id = (select id from games where title = $1)", [`Métiers ${marque}`]));
    await page.goto("/enseignant/bibliotheque");
    await page.getByLabel("Chercher").fill(`METIERS ${marque}`);
    await expect(page.getByRole("heading", { level: 3, name: `Métiers ${marque}` })).toBeVisible();
    await expect(page.getByText("Par Anonyme")).toBeVisible();
    expect(page.url(), "rien dans l'adresse").not.toContain(marque);
  });

  test("30. exporter : les trois formats au clavier, un vrai téléchargement, et l'impression", async ({ page }) => {
    test.setTimeout(90_000);
    await sansImprimer(page);
    await page.goto("/enseignant/bibliotheque");
    await page.getByLabel("Chercher").fill(marque);
    await lien(page, `Exporter Métiers ${marque}`).click();
    await titre(page, `Exporter « Métiers ${marque} »`);
    const exports = async () => (await uneLigne<{ n: number }>("select count(*)::int as n from exports e join games g on g.id = e.game_id where g.title = $1", [`Métiers ${marque}`])).n;
    // Google Docs et Canva : la vérité, et aucun bouton mort.
    await bouton(page, /^Canva/).click();
    await expect(page.getByText("Canva n'est pas encore offert.", { exact: false })).toBeVisible();
    await expect(bouton(page, "Exporter")).toHaveCount(0);
    await bouton(page, "Imprimer cette fiche").click();
    await expect.poll(() => imprime(page)).toBe(1);
    // PowerPoint n'a ni gros caractères, ni second niveau : l'écran ne les propose pas.
    await bouton(page, /^PowerPoint/).click();
    await expect(page.getByText("Gros caractères")).toHaveCount(0);
    await expect(page.getByText("Les réponses, chacune sur sa diapositive")).toBeVisible();
    expect(await exports()).toBe(0);

    const adresse = page.url();
    for (const [i, [nom, fin, debut]] of ([[/^Word/, "docx", "PK"], [/^PDF/, "pdf", "%PDF-"], [/^PowerPoint/, "pptx", "PK"]] as const).entries()) {
      await page.goto(adresse);
      await bouton(page, nom).focus();
      await page.keyboard.press("Space");
      await bouton(page, "Exporter").focus();
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/exporter\/[\w-]{36}\/pret/);
      await titre(page, /Votre fichier .* est prêt/);
      const arrivee = page.waitForEvent("download");
      await bouton(page, "Télécharger").focus();
      await page.keyboard.press("Enter");
      const fichier = await arrivee;
      expect(fichier.suggestedFilename()).toBe(`metiers-${marque}.${fin}`);
      expect((await readFile(await fichier.path())).subarray(0, 5).toString("latin1")).toMatch(new RegExp(`^${debut}`));
      await expect(page.getByText("Le fichier est dans vos téléchargements.")).toBeVisible();
      expect(await exports()).toBe(i + 1);
    }
    // Refaire le même export rend le même fichier, sans rien compter.
    const pret = page.url();
    await page.goto(adresse);
    await bouton(page, /^PowerPoint/).click();
    await bouton(page, "Exporter").dblclick();
    await page.waitForURL(pret);
    expect(await exports()).toBe(3);

    // Un refus se dit dans la page.
    await page.setViewportSize({ width: 320, height: 700 });
    await page.route("**/fichier", (r) => r.fulfill({ status: 500, body: "{}" }));
    await bouton(page, "Télécharger").click();
    await expect(page.getByText("Le téléchargement n'a pas fonctionné.", { exact: false })).toBeVisible();
    await page.unroute("**/fichier");
    await base((c) => c.query("update exports set expires_at = now() - interval '30 days' where game_id = (select id from games where title = $1)", [`Métiers ${marque}`]));
    await bouton(page, "Télécharger").click();
    await expect(page.getByText("Ce fichier n'est plus disponible.", { exact: false })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 1280, height: 720 });
    await base((c) => c.query("delete from exports where game_id = (select id from games where title = $1)", [`Métiers ${marque}`]));

    // Un export déjà prêt : son écran existe, et dit franchement si le fichier n'est plus là.
    const { id } = await uneLigne<{ id: string }>(`insert into exports (id, user_id, game_id, kind, format, file_name, pages, status, expires_at) select gen_random_uuid(), ${melanie}, id, 'fiche', 'docx', 'essai.docx', 2, 'pret', now() - interval '30 days' from games where title = $1 returning id`, [`Métiers ${marque}`]);
    await page.goto(`/enseignant/exporter/${id}/pret`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(bouton(page, /Télécharger/)).toHaveCount(0);
    expect((await page.request.get(`/enseignant/exporter/${id}/fichier`)).status()).toBe(404);
    await base((c) => c.query("delete from exports where id = $1", [id]));

    const { id: defi } = await uneLigne<{ id: string }>("select id from assignments where title = 'Trier les états de l''eau' and status = 'ouvert'");
    await page.goto(`/enseignant/exporter/${defi}?type=resultats`);
    await titre(page, /Exporter les résultats/);
    await page.goto(`/enseignant/exporter/${await eleveDemo("Naomi", "K.")}?type=bilan`);
    await titre(page, /Exporter le bilan de Naomi K./);
  });

  test("29. du matériel papier au jeu au tableau", async ({ page }) => {
    await sansImprimer(page);
    await page.goto("/enseignant/materiel");
    await titre(page, /.+/);
    for (const [i, quoi] of [/cartons/i, /diplôme/i, /réussite/i].entries()) {
      await bouton(page, new RegExp(`Exporter.*${quoi.source}`, "i")).click();
      await expect.poll(() => imprime(page), String(quoi)).toBe(i + 1);
    }
    await bouton(page, /Exporter.*cartes.*mémoire/i).click();
    await bouton(page, /Imprimer/).click();
    await expect.poll(() => imprime(page)).toBe(4);
    await page.goto("/enseignant/bibliotheque");
    await page.getByLabel("Chercher").fill("bingo multiplications");
    await lien(page, /^Essayer Bingo/).click();
    await page.waitForURL(/\/enseignant\/tableau\//);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("36. préparer la semaine au clavier, puis un défi", async ({ page }) => {
    await page.goto("/enseignant/planification");
    await titre(page, "Semaine du 4 janvier");
    await bouton(page, "Ajouter le lundi 11").or(bouton(page, /^Ajouter le lundi/i)).first().focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Quoi ?")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Écrivez ce que vous prévoyez.")).toBeVisible();
    await page.getByLabel("Quoi ?").fill(`Sortie ${marque}`);
    await page.getByLabel("Genre").selectOption({ label: "Hors plateforme" });
    await page.getByLabel("Quoi ?").press("Enter");
    await expect(page.getByText("La semaine est à jour.")).toBeVisible();
    await bouton(page, new RegExp(`Modifier : Sortie ${marque}`)).click();
    await page.getByRole("combobox", { name: /^Jour/ }).selectOption({ label: "Vendredi 8" });
    await bouton(page, "Enregistrer").click();
    await expect(bouton(page, new RegExp(`Modifier : Sortie ${marque}.*vendredi 8`, "i"))).toBeVisible();
    await bouton(page, new RegExp(`Modifier : Sortie ${marque}`)).click();
    await bouton(page, "Supprimer").click();
    await expect(page.getByText("C'est retiré de la semaine.")).toBeVisible();
    await lien(page, "Semaine suivante").click();
    await titre(page, "Semaine du 11 janvier");
  });

  test("cherche sans accents, par synonyme, sans rien mettre dans l'adresse", async ({ page }) => {
    await page.goto(`/enseignant/classes/${(await uneLigne<{ id: string }>(`select c.id from classes c join class_teachers ct on ct.class_id = c.id where c.name = '4e A' and ct.user_id = ${melanie}`)).id}`);
    await page.getByRole("searchbox").or(page.getByLabel(/Chercher/)).first().fill("naomi");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/enseignant/recherche");
    await expect(lien(page, /Voir : Naomi K\./)).toBeVisible();
    await page.getByLabel("Chercher").fill("METIERS");
    await page.getByLabel("Chercher").press("Enter");
    await titre(page, "Résultats pour « METIERS »");
    await expect(lien(page, `Donner : Métiers ${marque}`)).toBeVisible();
    await bouton(page, "Aide").click();
    expect(new URL(page.url()).search).toBe("");
    await page.getByLabel("Chercher").fill("x");
    await page.getByLabel("Chercher").press("Enter");
    await expect(page.getByText("Écrivez au moins deux lettres.")).toBeVisible();
  });

  test("32. de la fiche aux messages : écrire au parent, qui le lit", async ({ page, browser }) => {
    const debut = Date.now();
    await page.goto(`/enseignant/eleves/${await eleveDemo("Naomi", "K.")}`);
    await lien(page, /[Mm]essage|[ÉéEe]crire/).filter({ hasText: /parent|message/i }).last().click();
    await titre(page, "Messages");
    await expect(page.getByRole("heading", { level: 2, name: "Nadia Keïta" })).toBeVisible();
    const texte = `Bravo à Naomi <b>${marque}</b>`;
    await page.getByLabel(/Votre (réponse|message)/).fill(texte);
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByText(texte)).toBeVisible();
    await expect(page.getByLabel(/Votre (réponse|message)/)).toHaveValue("");
    await bouton(page, "Joindre une fiche").click();
    await expect(page.getByText("Un message ne porte pas encore de fichier.", { exact: false })).toBeVisible();
    await expect(lien(page, "Imprimer le bilan de l'élève.")).toHaveAttribute("href", /type=bilan/);
    for (const c of await courriels("nadia@exemple.ca", debut)) expect(`${c.sujet} ${c.texte}`).not.toContain(marque);

    const parent = await browser.newContext({ storageState: session("famille") });
    const chez = await parent.newPage();
    await chez.goto("/famille/messages");
    await expect(chez.getByText(texte)).toBeVisible();
    await parent.close();

    await bouton(page, "Écrire un message").click();
    const classe = await page.getByLabel("À qui ?").locator("option", { hasText: "Tous les parents de 4e A" }).getAttribute("value");
    await page.getByLabel("À qui ?").selectOption(classe!);
    await lien(page, "Ouvrir la conversation").click();
    await expect(page.getByRole("heading", { level: 2, name: "Tous les parents de 4e A" })).toBeVisible();
    await expect(page.getByText("Personne ne voit les autres familles.", { exact: false })).toBeVisible();
  });

  test("une fiche de leçon se modifie sur place", async ({ page }) => {
    await sansImprimer(page);
    const l = await uneLigne<{ id: string; title: string }>(`insert into lessons (id, owner_id, title, subject, grade, pages) values (gen_random_uuid(), ${melanie}, $1, 'sciences', 4, '[["L''arbre a des racines.", "Il a un tronc."]]') returning id, title`, [`L'arbre ${marque}`]);
    try {
      await page.goto(`/enseignant/ressources/${l.id}`);
      const phrase = page.getByRole("textbox", { name: "Phrase 2" });
      await phrase.click();
      await phrase.fill("Il a un gros tronc.");
      await page.keyboard.press("Enter");
      await expect(page.getByText("C'est enregistré.")).toBeVisible();
      await page.reload();
      await expect(page.getByRole("textbox", { name: "Phrase 2" })).toHaveText("Il a un gros tronc.");
      await page.getByRole("textbox", { name: "Phrase 2" }).fill("");
      await page.keyboard.press("Tab");
      await expect(page.getByText("Un texte ne peut pas rester vide.")).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Phrase 2" })).toHaveText("Il a un gros tronc.");
      await bouton(page, /^PDF/).click();
      await expect.poll(() => imprime(page)).toBe(1);
      await bouton(page, /^Word/).click();
      await expect(page.getByText("Word n'est pas encore offert", { exact: false })).toBeVisible();
      await bouton(page, "Donner à une classe").click();
      await bouton(page, "Donner").last().click();
      await expect(page.getByText(/La fiche est visible par 4e A/)).toBeVisible();
    } finally {
      await base((c) => c.query("delete from lessons where title = $1", [l.title]));
    }
  });

  test("les formulaires ne mettent rien dans l'adresse, même avant que la page soit prête", async ({ request }) => {
    for (const a of ["bibliotheque/partager", "recherche", "compte", "studio", "messages", "compte/courriel"]) {
      const formulaires = (await (await request.get(`/enseignant/${a}`)).text()).match(/<form[^>]*>/g) ?? [];
      expect(formulaires.length, a).toBeGreaterThan(0);
      expect(formulaires.filter((f) => !/method="post"/i.test(f)), a).toEqual([]);
    }
  });

  test("chaque lien mène à une adresse connue, et rien ne déborde à 320 px", async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 700 });
    const { id: jeu } = await uneLigne<{ id: string }>("select id from games where title = $1", [`Métiers ${marque}`]);
    const { id: lecon } = await uneLigne<{ id: string }>(`select id from lessons where owner_id = ${melanie} or owner_id is null limit 1`);
    const { id: defi } = await uneLigne<{ id: string }>("select id from assignments where title = 'Trier les états de l''eau' and status = 'ouvert'");
    const eleve = await eleveDemo("Naomi", "K.");
    const vus = new Set<string>();
    for (const a of ["bibliotheque", "bibliotheque/partager", `exporter/${jeu}`, `exporter/${defi}?type=resultats`, `exporter/${eleve}?type=bilan`, "planification", "materiel", "messages", "messages?avec=c1", "recherche", "compte", "compte/courriel", "studio", `studio?jeu=${jeu}`, `ressources/${lecon}`]) {
      await page.goto(`/enseignant/${a}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Rien n'est perdu.")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), a).toBeLessThanOrEqual(0);
      for (const h of await page.locator("a[href]").evaluateAll((l) => l.map((x) => x.getAttribute("href") ?? ""))) vus.add(h.split("#")[0]!);
    }
    const absents: string[] = [];
    for (const h of vus) if (h.startsWith("/") && (await request.get(h, { maxRedirects: 0 })).status() === 404) absents.push(h);
    // Agent ia. Tout autre lien mort fait échouer le test.
    expect(absents.filter((h) => !/^\/enseignant\/cours/.test(h))).toEqual([]);
    console.log("Liens vers d'autres lots :", [...new Set(absents.map((h) => h.replace(/[0-9a-f-]{36}/g, "[id]")))].sort().join(" "));
  });
});

test.describe("offre gratuite, exports du mois faits", () => {
  const courriel = `limite.${marque}@exemple.ca`;
  test.beforeAll(() => base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Alex Roy', $1, true, '{enseignant}')", [courriel])));
  test.afterAll(() => base((c) => c.query("delete from users where email = $1", [courriel])));

  test("30. la limite pendant l'export, l'écran qui l'explique, et l'impression toujours libre", async ({ page }) => {
    test.setTimeout(90_000);
    await sansImprimer(page);
    await entrerParCourriel(page, courriel);
    const { id: jeu } = await uneLigne<{ id: string }>("select id from games where owner_id is null and template_slug = 'quiz' and status = 'pret' limit 1");
    await page.goto(`/enseignant/exporter/${jeu}`);
    await expect(page.getByText("Il vous reste 5 exports ce mois-ci.")).toBeVisible();
    await bouton(page, "Exporter").click();
    await page.waitForURL(/\/pret$/);
    await page.goto(`/enseignant/exporter/${jeu}`);
    await expect(page.getByText("Il vous reste 4 exports ce mois-ci.")).toBeVisible();
    // Les autres exports du mois, faits ailleurs pendant que cette page est ouverte.
    await base((c) => c.query("update usage_counters set used = 5 where counter = 'export' and user_id = (select id from users where email = $1)", [courriel]));
    await bouton(page, /^PDF/).click();
    await bouton(page, "Exporter").click();
    await titre(page, "Vous avez fait vos 5 exports du mois");
    await expect(lien(page, "Passer à Pro")).toBeVisible();
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await lien(page, "Imprimer cette fiche").click();
    await titre(page, /^Exporter «/);
    await expect(bouton(page, "Exporter")).toBeDisabled();
    await bouton(page, "Imprimer cette fiche").click();
    await expect.poll(() => imprime(page)).toBe(1);
  });
});

test.describe("mon compte", () => {
  test.describe.configure({ mode: "serial" });
  const [avant, apres] = [`compte.${marque}@exemple.ca`, `neuf.${marque}@exemple.ca`];
  test.beforeAll(() => base((c) => c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Alex Roy', $1, true, '{enseignant}')", [avant])));

  test("10. nom, avis, courriel confirmé par lien, appareils, puis déconnexion partout", async ({ page }) => {
    test.setTimeout(90_000);
    await entrerParCourriel(page, avant);
    await page.goto("/enseignant/compte");
    await titre(page, "Mon compte");
    await expect(page.getByText("Gratuit : une classe", { exact: false })).toBeVisible();
    await expect(page.getByText("Pas encore offert")).toHaveCount(2);
    await page.getByRole("switch", { name: "Résumé du lundi matin" }).focus();
    await page.keyboard.press("Space");
    await expect.poll(async () => (await uneLigne<{ p: object }>("select email_preferences as p from user_settings where user_id = (select id from users where email = $1)", [avant]))?.p).toEqual({ resume_lundi: true });

    await page.getByLabel("Nom affiché aux élèves").fill("M. Roy");
    await page.getByLabel("Courriel", { exact: true }).fill("alex@@");
    await bouton(page, "Enregistrer").click();
    await expect(page.getByText("Cette adresse n'est pas complète", { exact: false })).toBeVisible();
    await expect(page.getByLabel("Nom affiché aux élèves")).toHaveValue("M. Roy");
    const debut = Date.now();
    await page.getByLabel("Courriel", { exact: true }).fill(apres);
    await bouton(page, "Enregistrer").click();
    await expect(page.getByText(`Ouvrez le lien envoyé à ${apres}`, { exact: false })).toBeVisible();
    await page.goto(await lienRecu(apres, debut));
    await titre(page, "Confirmer votre nouvelle adresse");
    await expect(page, "le jeton quitte l'adresse").not.toHaveURL(/jeton/);
    await bouton(page, "Confirmer").click();
    await titre(page, "Votre adresse est changée");
    await expect.poll(async () => (await courriels(avant, debut)).some((c) => c.sujet.includes("a changé"))).toBe(true);

    await page.goto("/enseignant/compte");
    await expect(page.getByLabel("Courriel", { exact: true })).toHaveValue(apres);
    await lien(page, "Voir mes appareils").click();
    await page.waitForURL("**/enseignant/compte/appareils");
    await page.goto("/enseignant/compte");
    await bouton(page, "Me déconnecter partout").click();
    await page.waitForURL((u) => u.pathname === "/");
    await page.goto("/enseignant/compte");
    await expect(page).toHaveURL(/\/connexion/);
  });

  test("28 (fin). la limite du mois : les vrais chiffres et les voies gratuites", async ({ page }) => {
    await entrerParCourriel(page, apres);
    // Sous la limite, la même adresse montre « Mes cours ».
    await page.goto("/enseignant/cours");
    await titre(page, "Mes cours deviennent des jeux");
    await base((c) => c.query("insert into usage_counters (id, user_id, counter, period_start, used) select gen_random_uuid(), id, 'jeu_ia', date_trunc('month', now() at time zone 'America/Toronto')::date, 5 from users where email = $1", [apres]));
    await page.goto("/enseignant/cours");
    await titre(page, "Vous avez créé vos 5 jeux du mois");
    const [annee, mois] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date()).split("-").map(Number);
    const suivant = new Intl.DateTimeFormat("fr-CA", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(annee!, mois!, 1)));
    await expect(page.getByText(`Le compteur repart le 1er ${suivant}.`)).toBeVisible();
    await expect(lien(page, "Passer à Pro")).toHaveAttribute("href", "/enseignant/abonnement/paiement");
    await lien(page, "Créer à la main").click();
    await titre(page, "Créer un jeu");
    await expect(bouton(page, "Enregistrer")).toBeVisible();
  });
});
