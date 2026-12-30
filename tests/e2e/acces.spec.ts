import { expect, test, type Page } from "@playwright/test";
import { base, eleveDemo, jetonNeuf, oublierLesEssais } from "./aide/base";
import { lienRecu } from "./aide/courriels";
import { codeDouble, entrerEleve, entrerEquipe, entrerParCourriel, montrerCarte, session } from "./aide/sessions";

// Parcours 5 à 11, 39 et 52 de docs/flows.md, pour les écrans de connexion, d'accord et de sécurité.
// Les pages d'arrivée des autres lots n'existent pas encore : on contrôle l'adresse, pas leur contenu.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
/** Toute violation de la politique de sécurité fait échouer le parcours. */
const violations: string[] = [];
test.beforeEach(({ page }) => {
  violations.length = 0;
  page.on("console", (m) => /Content Security Policy|Content-Security-Policy/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
});
test.afterEach(() => expect(violations).toEqual([]));

let numero = 0;
const adresseNeuve = (nom: string) => `${nom}.${Date.now().toString(36)}${numero++}@exemple.ca`;

test.describe("5. lien par courriel", () => {
  test("demander, recevoir, entrer ; le lien rejoué ne marche plus", async ({ page, browser }) => {
    const debut = Date.now() - 1000;
    await entrerParCourriel(page, "marc.tremblay@exemple.ca", "enseignant");
    await page.waitForURL("**/enseignant");
    const lien = await lienRecu("marc.tremblay@exemple.ca", debut);
    const autre = await browser.newPage();
    await autre.goto(lien);
    await autre.waitForURL("**/connexion/lien-expire");
    await titre(autre, "Ce lien ne marche plus");
    await expect(autre).toHaveURL(/lien-expire$/);
    await autre.close();
  });
  test("un antivirus qui ouvre le lien ne le consomme pas, et un autre appareil confirme d'abord", async ({ page, browser, request }) => {
    await oublierLesEssais();
    const debut = Date.now() - 1000;
    await page.goto("/connexion");
    await page.getByLabel("Votre courriel").fill("julie.benoit@exemple.ca");
    await bouton(page, "Recevoir mon lien de connexion").click();
    await titre(page, "Regardez vos courriels");
    const lien = await lienRecu("julie.benoit@exemple.ca", debut);
    // Un robot de messagerie : simple lecture, puis un vrai navigateur sans clic.
    expect((await request.get(lien)).status()).toBe(200);
    const robot = await browser.newPage();
    await robot.goto(lien);
    await titre(robot, "Entrez dans Architect");
    expect(robot.url()).not.toContain("jeton");
    await robot.close();
    const telephone = await browser.newPage();
    await telephone.goto(lien);
    await expect(telephone.getByText(/•/)).toBeVisible();
    await bouton(telephone, "Entrer").click();
    await telephone.waitForURL((u) => !u.pathname.startsWith("/connexion/entrer") && !u.pathname.startsWith("/connexion/lien"));
    await telephone.close();
  });
  test("compte inconnu : même écran qu'un compte connu", async ({ page }) => {
    await oublierLesEssais();
    await page.goto("/connexion");
    await page.getByLabel("Votre courriel").fill(adresseNeuve("inconnu"));
    await bouton(page, "Recevoir mon lien de connexion").click();
    await titre(page, "Regardez vos courriels");
  });
  test("adresse temporaire : on explique et on corrige", async ({ page }) => {
    await oublierLesEssais();
    await page.goto("/inscription");
    await page.getByLabel("Votre prénom et votre nom").fill("Aline Essai");
    await page.getByLabel("Votre courriel").fill("aline@boite.yopmail.com");
    await bouton(page, "Recevoir mon lien").click();
    await titre(page, "Utilisez une adresse durable");
    await expect(page.getByText(/est une adresse temporaire/)).toBeVisible();
    const courriel = adresseNeuve("aline");
    const debut = Date.now() - 1000;
    await page.getByLabel("Votre courriel").fill(courriel);
    await bouton(page, "Continuer").click();
    await titre(page, "Regardez vos courriels");
    await page.goto(await lienRecu(courriel, debut));
    await page.waitForURL("**/enseignant");
  });
  test("redirection : une adresse d'un autre site est ignorée", async ({ page }) => {
    await entrerParCourriel(page, "david.lavoie@exemple.ca", "enseignant", "//pirate.ca/enseignant");
    await page.waitForURL("http://localhost:*/enseignant");
  });
  test("session fermée : la page suivante renvoie à la connexion, puis revient au bon endroit", async ({ page }) => {
    await page.goto("/enseignant/compte/appareils");
    await expect(page).toHaveURL(/\/connexion\?suite=%2Fenseignant%2Fcompte%2Fappareils$/);
    await page.goto("/connexion/session-fermee");
    await titre(page, "Vous êtes resté inactif un moment");
    await page.getByRole("link", { name: "Me reconnecter" }).click();
    await page.waitForURL("**/connexion");
  });
});

test.describe("6. élève", () => {
  test("code de classe : la liste apparaît après un bon code seulement", async ({ page }) => {
    await oublierLesEssais();
    await page.goto("/classe");
    await expect(page.getByText("Qui es-tu ?")).toHaveCount(0);
    await page.getByLabel("Le code de ta classe").fill("ORIGNAL-99");
    await bouton(page, "Continuer").click();
    await expect(page.getByText(/^Ce code ne marche pas/)).toBeVisible();
    await page.getByLabel("Le code de ta classe").fill("foret 28");
    await bouton(page, "Continuer").click();
    await expect(page.getByText("Qui es-tu ?")).toBeVisible();
    await bouton(page, "Liam R.").click();
    await titre(page, "Bonjour Liam !");
    expect(page.url()).toMatch(/\/classe\/image$/);
  });
  test("carte, première image, puis trois erreurs ferment l'image", async ({ page, browser }) => {
    await entrerEleve(page, "Félix", "G.", "Bateau");
    const contexte = await browser.newContext();
    const p = await contexte.newPage();
    await oublierLesEssais();
    await p.goto("/classe");
    await p.getByLabel("Le code de ta classe").fill("FORET-28");
    await bouton(p, "Continuer").click();
    await bouton(p, "Félix G.").click();
    await bouton(p, "Sapin").click();
    await expect(p.getByText("Il te reste 2 essais.")).toBeVisible();
    await bouton(p, "Fleur").click();
    await expect(p.getByText("Il te reste 1 essai.")).toBeVisible();
    await bouton(p, "Maison").click();
    await expect(p.getByText(/On fait une pause avec les images/)).toBeVisible();
    // Même la bonne image n'ouvre plus rien : il faut la carte.
    await expect(bouton(p, "Bateau")).toHaveCount(0);
    await contexte.close();
    const carte = await browser.newContext();
    const q = await carte.newPage();
    await montrerCarte(q, await eleveDemo("Félix", "G."), true);
    await expect(q.getByText(/^Choisis ton image secrète/)).toBeVisible();
    await carte.close();
  });
  test("trop de codes : une pause avec la vraie durée", async ({ page }) => {
    await oublierLesEssais();
    await page.goto("/classe");
    for (let i = 0; i < 40 && !page.url().includes("/connexion/pause"); i++) {
      await page.getByLabel("Le code de ta classe").fill(`RENARD-${10 + i}`);
      const reponse = page.waitForResponse((r) => r.request().method() === "POST");
      await bouton(page, "Continuer").click();
      await reponse;
      await page.waitForTimeout(150);
    }
    await titre(page, "Faisons une pause");
    await expect(bouton(page, /^Réessayer dans \d+ minute/)).toHaveAttribute("aria-disabled", "true");
    await expect(page.getByText(/Personne n'est entré dans votre compte/)).toBeVisible();
    await oublierLesEssais();
  });
});

/** Une demande d'accord neuve pour un élève inventé de la 4e A. */
async function demandeAccord(courriel: string) {
  const { jeton, empreinte } = jetonNeuf();
  const id = crypto.randomUUID();
  await base(async (c) => {
    const { rows } = await c.query<{ class_id: string; version_id: string; requested_by: string; school_id: string }>("select r.class_id, r.version_id, r.requested_by, c.school_id from consent_requests r join classes c on c.id = r.class_id where c.name = '4e A' limit 1");
    const m = rows[0]!;
    await c.query("insert into students (id, first_name, last_initial, grade, school_id, origin, created_by) values ($1, 'Zoé', 'T.', 4, $2, 'import', $3)", [id, m.school_id, m.requested_by]);
    await c.query("insert into enrollments (id, class_id, student_id) values (gen_random_uuid(), $1, $2)", [m.class_id, id]);
    await c.query("insert into consent_requests (id, student_id, class_id, version_id, requested_by, parent_email, token_hash, status, sent_at, expires_at) values (gen_random_uuid(), $1, $2, $3, $4, $5, $6, 'envoyee', now(), now() + interval '30 days')", [id, m.class_id, m.version_id, m.requested_by, courriel, empreinte]);
  });
  return { jeton, id };
}
const oublierEleve = (id: string) => base((c) => c.query("delete from students where id = $1", [id])).catch(() => {});

test.describe("7. accord du parent", () => {
  test("rien n'est coché ; point par point ; l'enfant entre par l'appareil familial", async ({ page }) => {
    const { jeton, id } = await demandeAccord(adresseNeuve("parent"));
    await oublierLesEssais();
    await page.goto(`/accord/ouvrir#jeton=${jeton}`);
    await titre(page, "Donnez votre accord pour Zoé");
    expect(page.url()).not.toContain(jeton);
    for (const s of await page.getByRole("switch").all()) await expect(s).not.toBeChecked();
    await page.getByLabel("Votre nom complet, comme signature").fill("Alex Tessier");
    await bouton(page, "Donner mon accord").click();
    await expect(page.getByText(/^Sans le compte, Zoé ne peut pas entrer/)).toBeVisible();
    await page.getByRole("switch", { name: /Créer son compte/ }).click();
    await page.getByLabel("Votre nom complet, comme signature").fill("Alex Tessier");
    await bouton(page, "Donner mon accord").click();
    await titre(page, "C'est noté, merci");
    const signes = await base(async (c) => (await c.query<{ scope: string; granted: boolean }>("select scope, granted from consents where student_id = $1 order by scope", [id])).rows);
    expect(signes).toEqual([{ scope: "compte", granted: true }, { scope: "partage", granted: false }, { scope: "tournois", granted: false }]);
    await bouton(page, "Faire entrer Zoé").click();
    await titre(page, "Qui joue maintenant ?");
    await bouton(page, /Zoé/).click();
    await bouton(page, "Étoile").click();
    await page.waitForURL("**/eleve/bienvenue");
    await oublierEleve(id);
  });
  test("refuser efface, sans perdre la possibilité de changer d'avis", async ({ page }) => {
    const { jeton, id } = await demandeAccord(adresseNeuve("refus"));
    await oublierLesEssais();
    await page.goto(`/accord/ouvrir#jeton=${jeton}`);
    await bouton(page, "Je refuse").click();
    await titre(page, "Aucun compte n'est créé");
    await bouton(page, "Je veux quand même donner mon accord").click();
    await titre(page, "Donnez votre accord pour Zoé");
    await oublierEleve(id);
  });
  test("une demande inconnue s'explique", async ({ page }) => {
    await oublierLesEssais();
    await page.goto(`/accord/ouvrir#jeton=${jetonNeuf().jeton}`);
    await expect(page.getByText(/n'est plus ouverte/)).toBeVisible();
  });
});

test("8. invitation par l'école", async ({ page }) => {
  const { jeton, empreinte } = jetonNeuf();
  const courriel = adresseNeuve("invite");
  await base((c) => c.query("insert into invitations (id, kind, email, school_id, invited_by, token_hash, status, expires_at, last_sent_at) select gen_random_uuid(), 'enseignant', $1, s.id, u.id, $2, 'envoyee', now() + interval '14 days', now() from schools s, users u where s.join_code = 'ERABLES-2026' and u.email = 'karim.haddad@exemple.ca'", [courriel, empreinte]));
  await oublierLesEssais();
  await page.goto(`/invitation/ouvrir#jeton=${jeton}`);
  await titre(page, /vous invite sur Architect/);
  await expect(page.getByLabel("Courriel de l'école")).toHaveValue(courriel);
  await page.getByLabel("Votre nom").fill("Inès Essai");
  await bouton(page, "Accepter l'invitation").click();
  await page.waitForURL(/\/enseignant/);
  expect(await base(async (c) => (await c.query("select m.status from memberships m join users u on u.id = m.user_id where u.email = $1", [courriel])).rows)).toEqual([{ status: "actif" }]);
});

test.describe("9. équipe", () => {
  test("double vérification obligatoire ; code de secours utilisé une seule fois", async ({ page, browser }) => {
    const courriel = "emilie.nguyen@exemple.ca";
    const { secret, codes } = await entrerEquipe(page, courriel);
    expect(codes).toHaveLength(10);
    const autre = await browser.newPage();
    await entrerParCourriel(autre, courriel);
    await titre(autre, "Entrez le code à 6 chiffres");
    // Sans le deuxième code, aucune page de l'administration ne s'ouvre.
    await autre.goto("/admin/journal/connexions");
    await autre.waitForURL("**/admin/verification*");
    await autre.getByLabel("Code").fill("000000");
    await bouton(autre, "Ouvrir l'administration").click();
    await expect(autre.getByText(/^Ce code n'est pas bon/)).toBeVisible();
    await autre.getByRole("link", { name: "Je n'ai plus mon téléphone" }).click();
    await autre.getByLabel("Code de secours").fill(codes[0]!);
    await bouton(autre, "Ouvrir l'administration").click();
    await autre.waitForURL("**/admin");
    // Relecture n'a pas le droit aux tentatives de connexion.
    await autre.goto("/admin/journal/connexions");
    await titre(autre, "Cette page n'est pas ouverte à votre compte");
    await autre.close();
    expect(await codeDouble(secret)).toMatch(/^\d{6}$/);
  });
  test("un enseignant n'ouvre pas l'administration", async ({ browser }) => {
    const c = await browser.newContext({ storageState: session("enseignant") });
    const p = await c.newPage();
    await p.goto("/admin/journal/connexions");
    await p.waitForURL("**/acces-refuse");
    await p.getByRole("link", { name: "Revenir à mes classes" }).click();
    await p.waitForURL("**/enseignant");
    await c.close();
  });
});

test("10. surveiller ses appareils : déconnecter un voleur ferme vraiment sa session", async ({ page, browser }) => {
  const courriel = "enseignant3@exemple.ca";
  await entrerParCourriel(page, courriel);
  const voleur = await browser.newPage();
  await entrerParCourriel(voleur, courriel);
  await voleur.goto("/enseignant/compte/appareils");
  await titre(voleur, "Appareils et connexions");
  await page.goto("/enseignant/compte/appareils");
  await expect(page.getByText("Cet appareil", { exact: true })).toBeVisible();
  await bouton(page, "Déconnecter tous les autres").click();
  await expect(bouton(page, "Déconnecter").and(page.locator(":text-is('Déconnecter')"))).toHaveCount(0);
  await voleur.reload();
  await voleur.waitForURL(/\/connexion/);
  await voleur.close();
});

test("11. fermer un compte : le mot exact, puis plus rien ne s'ouvre", async ({ page }) => {
  await oublierLesEssais();
  const courriel = adresseNeuve("depart");
  const debut = Date.now() - 1000;
  await page.goto("/inscription");
  await page.getByLabel("Votre prénom et votre nom").fill("Denis Part");
  await page.getByLabel("Votre courriel").fill(courriel);
  await bouton(page, "Recevoir mon lien").click();
  await page.goto(await lienRecu(courriel, debut));
  await page.waitForURL("**/enseignant");
  await page.goto("/compte/supprimer");
  await page.getByLabel("Écrivez SUPPRIMER pour confirmer").fill("supprimer");
  await bouton(page, "Supprimer définitivement").click();
  await expect(page.getByText("Écrivez SUPPRIMER en majuscules pour confirmer.")).toBeVisible();
  await page.getByLabel("Écrivez SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await bouton(page, "Supprimer définitivement").click();
  await titre(page, "Le compte est fermé");
  await page.goto("/enseignant/compte/appareils");
  await page.waitForURL(/\/connexion/);
});

test("39. un parent ajoute un enfant", async ({ page }) => {
  await oublierLesEssais();
  const courriel = adresseNeuve("famille");
  const debut = Date.now() - 1000;
  await page.goto("/inscription/parent");
  await page.getByLabel("Votre prénom et votre nom").fill("Lou Parent");
  await page.getByLabel("Votre courriel").fill(courriel);
  await bouton(page, "Recevoir mon lien").click();
  await page.goto(await lienRecu(courriel, debut));
  await page.waitForURL((u) => !u.pathname.startsWith("/connexion/entrer"));
  await page.goto("/inscription/parent");
  await page.getByLabel("Son prénom").fill("Milo");
  await page.getByLabel("Année scolaire").selectOption("3");
  await bouton(page, "Continuer").click();
  await titre(page, "Donnez votre accord pour Milo");
  await page.getByRole("switch", { name: /Créer son compte/ }).click();
  await page.getByLabel("Votre nom complet, comme signature").fill("Lou Parent");
  await bouton(page, "Donner mon accord").click();
  await titre(page, "C'est noté, merci");
  await bouton(page, "Faire entrer Milo").click();
  await titre(page, "Qui joue maintenant ?");
  await expect(bouton(page, /Milo/)).toContainText("3e année");
});

test.describe("52. repousser une attaque", () => {
  test.use({ storageState: session("admin") });
  test("voir, exporter, refuser un domaine, tester une adresse", async ({ page }) => {
    await page.goto("/admin/journal/connexions");
    await titre(page, "Tentatives de connexion");
    const corps = (await page.locator("main").innerText()).toLowerCase();
    // Masqué : jamais une adresse complète, ni un réseau complet.
    expect(corps).not.toMatch(/[a-z]{4,}\.[a-z]+@/);
    expect(corps).not.toMatch(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
    const fichier = page.waitForEvent("download");
    await bouton(page, "Exporter").click();
    expect((await fichier).suggestedFilename()).toBe("tentatives-de-connexion.csv");
    await page.getByRole("link", { name: "Domaines refusés" }).click();
    await titre(page, "Domaines de courriel");
    const domaine = `essai-${Date.now().toString(36)}.example`;
    await page.getByLabel("Ajouter un domaine").fill(domaine);
    await bouton(page, "Refuser").click();
    const ligne = page.getByRole("row", { name: new RegExp(domaine) });
    await expect(ligne).toContainText("Ajouté par Camille");
    await page.getByLabel("Courriel", { exact: true }).fill(`a@sous.${domaine}`);
    await bouton(page, "Tester").click();
    await expect(page.getByText("Refusée : domaine temporaire.")).toBeVisible();
    await ligne.getByRole("button", { name: "Retirer" }).click();
    await expect(ligne).toHaveCount(0);
  });
});
