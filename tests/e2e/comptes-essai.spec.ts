// Le script `pnpm comptes:essai` : chaque lien affiché ouvre le bon espace, une seule fois.
import { expect, test } from "@playwright/test";
import { preparer } from "../../scripts/comptes-essai";
import { adresse } from "../../src/server/db/adresses";
import { oublierLesEssais } from "./aide/base";
import { courriels } from "./aide/courriels";

const ARRIVEES: Record<string, RegExp> = { Enseignant: /^\/enseignant/, Famille: /^\/famille/, École: /^\/ecole/, Admin: /^\/admin\/verification/, "Enseignant neuf": /^\/enseignant/, "Famille neuve": /^\/famille|^\/inscription\/parent|^\/accord/ };

test("comptes d'essai : chaque lien ouvre le bon espace, une seule fois", async ({ browser, baseURL }) => {
  test.slow();
  const { comptes: tous } = await preparer(adresse("DATABASE_URL_DIRECT"), new URL(baseURL!).origin, { neuf: true });
  // Une base déjà servie garde ses anciens comptes vides : le plus récent de chaque profil est le premier.
  const comptes = tous.filter((x, i) => tous.findIndex((y) => y.profil === x.profil) === i);
  expect(comptes.map((c) => c.profil)).toEqual(Object.keys(ARRIVEES));
  for (const c of comptes) {
    const contexte = await browser.newContext({ locale: "fr-CA" });
    const page = await contexte.newPage();
    await page.goto(c.lien);
    // Le lien n'a pas été demandé par ce navigateur : l'application fait confirmer.
    await page.getByRole("button").first().click();
    await page.waitForURL((u) => ARRIVEES[c.profil]!.test(u.pathname));
    await expect(page.getByRole("heading", { level: 1 }).first(), c.profil).toBeVisible();
    console.log(`${c.profil} : ${new URL(page.url()).pathname}, ${await page.getByRole("heading", { level: 1 }).first().textContent()}`);
    await contexte.close();
  }

  // L'élève : le parent ouvre l'appareil, l'enfant touche son prénom et son image. Ensuite, le code de classe suffit avec cette image.
  const { comptes: autres } = await preparer(adresse("DATABASE_URL_DIRECT"), new URL(baseURL!).origin);
  const maison = await browser.newContext({ locale: "fr-CA" });
  const p = await maison.newPage();
  await p.goto(autres.find((c) => c.profil === "Famille")!.lien);
  await p.getByRole("button", { name: "Entrer", exact: true }).click();
  await p.waitForURL(/\/famille/);
  await p.goto("/profils");
  await p.getByRole("button", { name: "Ouvrir cet appareil à mes enfants" }).click();
  await p.getByRole("button", { name: /^Naomi/ }).click();
  await p.getByRole("button", { name: "Sapin", exact: true }).click();
  await p.waitForURL(/\/eleve/);
  await maison.close();
  const classe = await browser.newContext({ locale: "fr-CA" });
  const q = await classe.newPage();
  await q.goto("/classe");
  await q.getByLabel("Le code de ta classe").fill("FORET-28");
  await q.getByRole("button", { name: "Continuer" }).click();
  await q.getByRole("button", { name: /^Naomi/ }).click();
  await q.getByRole("button", { name: "Sapin", exact: true }).click();
  await q.waitForURL(/\/eleve/);
  await classe.close();

  const page = await browser.newPage();
  await page.goto(comptes[0]!.lien);
  await expect(page).toHaveURL(/lien-expire/);

  // La voie ordinaire : courriel, mot de passe, code. L'admin a sa propre porte.
  const BOUTONS: Record<string, RegExp> = { Enseignant: /^Enseignant/, Famille: /^Parent/, École: /^École/ };
  await oublierLesEssais();
  for (const c of autres.filter((x) => x.profil in BOUTONS || x.profil === "Admin")) {
    const contexte = await browser.newContext({ locale: "fr-CA" });
    const w = await contexte.newPage();
    const debut = Date.now();
    await w.goto(c.profil === "Admin" ? "/magicboard" : "/connexion");
    if (c.profil !== "Admin") await w.getByRole("button", { name: BOUTONS[c.profil]! }).click();
    await w.getByLabel("Votre courriel").fill(c.courriel);
    await w.getByLabel("Mot de passe", { exact: true }).fill(c.motDePasse);
    await w.getByRole("button", { name: "Me connecter" }).click();
    await w.waitForURL("**/connexion/code");
    let code: string | undefined;
    await expect.poll(async () => (code = (await courriels(c.courriel, debut)).map((x) => /\b\d{6}\b/.exec(x.texte)?.[0]).filter(Boolean).at(-1))).toBeTruthy();
    await w.getByRole("textbox").fill(code!);
    await w.getByRole("button", { name: "Entrer", exact: true }).click();
    await w.waitForURL((u) => (c.profil === "Admin" ? /^\/admin$/ : ARRIVEES[c.profil]!).test(u.pathname));
    await expect(w.getByRole("heading", { level: 1 }).first(), c.profil).toBeVisible();
    await contexte.close();
  }
});
