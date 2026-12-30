import { expect, test, type Page } from "@playwright/test";
import { base } from "./aide/base";
import { lienRecu } from "./aide/courriels";
import { entrerParCourriel, session } from "./aide/sessions";

// Parcours 8 et 41 à 45 de docs/flows.md, sauf le paiement par carte. Ce qui écrit se fait dans une école neuve : celle de démonstration ne change pas.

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

test.describe("une école neuve", () => {
  test.describe.configure({ mode: "serial" });
  const marque = Date.now().toString(36);
  const [courriel, invite] = [`direction.${marque}@exemple.ca`, `prof.${marque}@exemple.ca`];
  const etat = `.sessions/direction-${marque}.json`;
  const ecole = `École Essai ${marque}`;
  test.beforeAll(() =>
    base(async (c) => {
      await c.query("insert into users (id, name, email, email_verified, spaces) values (gen_random_uuid(), 'Renée Fortin', $1, true, '{}')", [courriel]);
      await c.query("insert into schools (id, name, province, status) values (gen_random_uuid(), $1, 'QC', 'active')", [ecole]);
      await c.query("insert into memberships (id, user_id, school_id, role, status) select gen_random_uuid(), u.id, s.id, 'direction', 'actif' from users u, schools s where u.email = $1 and s.name = $2", [courriel, ecole]);
    }),
  );
  test.afterAll(() => base((c) => c.query("delete from students where school_id = (select id from schools where name = $1 or name = $2)", [ecole, `${ecole} B`]).then(() => undefined)));
  const ouvrir = async (page: Page, chemin: string) => {
    await page.goto(chemin);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  };

  test("41 et 8. invite, l'enseignant accepte, puis on change ses classes, on le retire et on annule", async ({ page, browser }) => {
    test.setTimeout(90_000);
    await entrerParCourriel(page, courriel, "ecole");
    await titre(page, ecole);
    await page.context().storageState({ path: etat });
    await lien(page, "Enseignants").first().click();
    await lien(page, "Inviter des enseignants").click();
    await titre(page, "Inviter des enseignants");
    await bouton(page, "Envoyer les invitations").click();
    await expect(page.getByLabel("Courriels, un par ligne")).toHaveAttribute("aria-invalid", "true");
    const debut = Date.now();
    await page.getByLabel("Courriels, un par ligne").fill(`${invite}\npas-un-courriel`);
    await bouton(page, "Envoyer les invitations").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("1 invitation envoyée.")).toBeVisible();
    // Ce qui est refusé reste dans le champ.
    await expect(page.getByLabel("Courriels, un par ligne")).toHaveValue("pas-un-courriel");

    const contexte = await browser.newContext();
    const chez = await contexte.newPage();
    await chez.goto(await lienRecu(invite, debut));
    await expect(chez.getByRole("heading", { level: 1 })).toContainText("vous invite sur Architect");
    const nom = chez.getByLabel("Votre nom");
    if (await nom.count()) await nom.fill("Paul Neuf");
    await chez.getByRole("button", { name: "Accepter l'invitation" }).click();
    await chez.waitForURL("**/enseignant**");
    await contexte.close();

    await base((c) => c.query("insert into classes (id, school_id, name, grade, school_year) select gen_random_uuid(), id, '3e A', 3, '2026-2027' from schools where name = $1", [ecole]));
    await ouvrir(page, "/ecole/enseignants");
    await lien(page, /^Changer : /).click();
    await page.getByRole("checkbox", { name: "3e A" }).focus();
    await page.keyboard.press("Space");
    await bouton(page, "Enregistrer").click();
    await page.waitForURL("**/ecole/enseignants");
    await expect(page.getByRole("row", { name: /3e A/ })).toBeVisible();
    await lien(page, /^Changer : /).click();
    await bouton(page, "Retirer de l'école").or(bouton(page, "Retirer de l’école")).click();
    await expect(page.getByText(/ne fait plus partie/)).toBeVisible();
    await bouton(page, "Annuler").click();
    await expect(page.getByRole("checkbox", { name: "3e A" })).toBeChecked();
    await ouvrir(page, "/ecole/enseignants");
    await expect(page.getByRole("row", { name: /3e A/ })).toBeVisible();
  });

  test("42. importe les classes : refus clair, correction, confirmation, relance sans doublon", async ({ browser }) => {
    test.setTimeout(90_000);
    const contexte = await browser.newContext({ storageState: etat });
    const page = await contexte.newPage();
    await ouvrir(page, "/ecole/classes");
    const modele = page.waitForEvent("download");
    await lien(page, "Télécharger le modèle").click();
    expect((await modele).suggestedFilename()).toBe("modele-ecole.xlsx");
    const envoyer = async (nom: string, texte: string) => {
      const choix = page.waitForEvent("filechooser");
      await bouton(page, "Choisir un fichier").click();
      await (await choix).setFiles({ name: nom, mimeType: "text/csv", buffer: Buffer.from(texte) });
    };
    await envoyer("photo.csv", "%PDF-1.7 rien");
    await expect(page.getByText("Ce fichier n’est ni un .xlsx ni un .csv.")).toBeVisible();
    await envoyer("autre.csv", "Nom;Code\nRoy;12");
    await expect(page.getByText("Il manque une colonne")).toBeVisible();
    const liste = "Prénom;Initiale;Classe\nLia;M;3e A\nNoé;R;4B\nEmma;P;3e A\nEmma;P;3e A\n";
    await envoyer("liste.csv", liste);
    await titre(page, "Vérifiez avant d'importer");
    const compter = () => base(async (c) => (await c.query<{ n: number }>("select count(*)::int as n from students where school_id = (select id from schools where name = $1)", [ecole])).rows[0]!.n);
    expect(await compter()).toBe(0);
    await expect(page.getByText("Classe « 4B » inconnue")).toBeVisible();
    await page.getByLabel("Classe").selectOption("3e A");
    await bouton(page, "Corriger").click();
    await expect(page.getByText("Corrigée")).toHaveCount(1);
    await page.getByLabel("Initiale").fill("Pe.");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Corrigée")).toHaveCount(2);
    await bouton(page, "Importer 4 élèves").click();
    await titre(page, "Import terminé");
    expect(await compter()).toBe(4);
    await lien(page, "Voir les classes").click();
    await expect(page.getByRole("row", { name: /3e A/ })).toContainText("0 sur 4");
    await envoyer("liste.csv", "Prénom;Initiale;Classe\nLia;M;3e A\n");
    await titre(page, "Vérifiez avant d'importer");
    await bouton(page, "Importer 1 élève").click();
    await titre(page, "Import terminé");
    expect(await compter()).toBe(4);
    await contexte.close();
  });

  test("44. change l'adresse, reçoit la facture et son PDF ; la carte mène au paiement", async ({ browser }) => {
    test.setTimeout(60_000);
    const contexte = await browser.newContext({ storageState: etat });
    const page = await contexte.newPage();
    await ouvrir(page, "/ecole/licence");
    await page.getByLabel("Nombre d'élèves").fill("0");
    await expect(bouton(page, "Recevoir la facture")).toBeDisabled();
    await page.getByLabel("Nombre d'élèves").fill("340");
    await expect(page.getByText(/1.954,58/)).toBeVisible();
    await bouton(page, "Recevoir la facture").click();
    await page.getByRole("link", { name: "compte de l’école" }).click();
    await titre(page, "Compte de l'école");
    await page.getByLabel("Adresse de facturation").fill("1, rue Neuve, Québec");
    await page.getByLabel("Année scolaire").selectOption("septembre_juin");
    await bouton(page, "Enregistrer").click();
    await expect(page.getByText("C’est enregistré.")).toBeVisible();
    await expect(page.getByLabel("Année scolaire")).toHaveValue("septembre_juin");
    await ouvrir(page, "/ecole/licence");
    await page.getByLabel("Nombre d'élèves").fill("340");
    await bouton(page, "Recevoir la facture").click();
    await page.waitForURL("**/factures/ARC-E-*");
    await expect(page.getByText("1, rue Neuve, Québec")).toBeVisible();
    await expect(page.getByText(/1.954,58/)).toBeVisible();
    await expect(lien(page, "Payer par carte")).toHaveAttribute("href", "/ecole/licence/paiement");
    const pdf = page.waitForEvent("download");
    await lien(page, "Télécharger en PDF").click();
    expect((await pdf).suggestedFilename()).toMatch(/^facture-ARC-E-\d+\.pdf$/);
    // Une autre école ne trouve pas cette facture.
    const autre = await browser.newContext({ storageState: session("ecole") });
    const numero = new URL(page.url()).pathname;
    expect([(await autre.request.get(numero)).status(), (await autre.request.get(`${numero}/pdf`)).status()]).toEqual([404, 404]);
    await autre.close();
    await contexte.close();
  });
});

test.describe("École des Érables", () => {
  test.use({ storageState: session("ecole") });

  test("43. le rapport par niveau ne nomme personne", async ({ page }) => {
    await page.goto("/ecole");
    await titre(page, "École des Érables");
    await lien(page, "Voir le rapport").click();
    await titre(page, "Rapport par niveau");
    const noms = await base(async (c) => (await c.query<{ n: string }>("select u.name as n from users u join memberships m on m.user_id = u.id join schools s on s.id = m.school_id where s.name = 'École des Érables' and m.role = 'enseignant'")).rows.map((x) => x.n));
    const texte = await page.locator("main").innerText();
    for (const n of noms) expect(texte).not.toContain(n);
    const pdf = page.waitForEvent("download");
    await lien(page, "Exporter en PDF").click();
    expect((await pdf).suggestedFilename()).toBe("rapport-par-niveau.pdf");
  });

  test("45. documents, registre sans nom, et chemin pour signaler un incident", async ({ page, request }) => {
    await page.goto("/ecole/renseignements");
    await titre(page, "Renseignements personnels");
    for (const [nom, fichier] of [["Télécharger : Évaluation de la vie privée", "evaluation-vie-privee.pdf"], ["Télécharger : Contrat de service", "contrat-de-service.pdf"], ["Exporter le registre", "registre-des-accords.csv"]] as const) {
      const f = page.waitForEvent("download");
      await lien(page, nom).click();
      expect((await f).suggestedFilename()).toBe(fichier);
    }
    expect(await (await request.get("/ecole/renseignements/registre")).text()).not.toMatch(/Naomi|Gagnon|Tremblay/);
    await expect(lien(page, "Signaler un incident")).toHaveAttribute("href", "/contact");
    await lien(page, "Voir : Liste des fournisseurs").click();
    await expect(page).toHaveURL(/\/confiance\//);
  });

  test("une école ne passe pas par les pages des familles", async ({ request }) => {
    for (const p of ["/famille", "/enseignant"]) expect((await request.get(p, { maxRedirects: 0 })).status(), p).not.toBe(200);
  });

  test("un formulaire envoyé avant que la page soit prête ne met rien dans l'adresse", async ({ request }) => {
    for (const a of ["enseignants/inviter", "licence", "compte"]) {
      const formulaires = (await (await request.get(`/ecole/${a}`)).text()).match(/<form[^>]*>/g) ?? [];
      expect(formulaires.length, a).toBeGreaterThan(0);
      expect(formulaires.filter((f) => !/method="post"/i.test(f)), a).toEqual([]);
    }
  });

  test("chaque lien mène à une adresse connue, et aucun écran ne déborde à 320 px", async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 700 });
    const membre = await base(async (c) => (await c.query<{ id: string }>("select m.id from memberships m join users u on u.id = m.user_id join schools s on s.id = m.school_id where s.name = 'École des Érables' and u.email = 'melanie.gagnon@exemple.ca'")).rows[0]!.id);
    const vus = new Set<string>();
    for (const a of ["/ecole", "/ecole/enseignants", "/ecole/enseignants/inviter", `/ecole/enseignants/inviter?membre=${membre}`, "/ecole/classes", "/ecole/rapport", "/ecole/licence", "/ecole/renseignements", "/ecole/compte", "/factures/ARC-E-0148"]) {
      const r = await page.goto(a);
      expect(r!.status(), a).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), a).toBeLessThanOrEqual(0);
      if (process.env.VUES) await page.screenshot({ path: `${process.env.VUES}/eco${a.replace(/[^a-z]+/gi, "-").slice(0, 50)}.png`, fullPage: true });
      for (const h of await page.locator("a[href]").evaluateAll((l) => l.map((x) => x.getAttribute("href") ?? ""))) vus.add(h.split("#")[0]!);
    }
    const absents: string[] = [];
    for (const h of vus) if (h.startsWith("/") && !/\/(?:pdf|modele|evaluation|contrat|registre)$/.test(h) && (await request.get(h, { maxRedirects: 0 })).status() === 404) absents.push(h);
    // Le paiement par carte appartient au lot paiement. Tout autre lien mort fait échouer le test.
    expect(absents.filter((h) => h !== "/ecole/licence/paiement")).toEqual([]);
  });
});
