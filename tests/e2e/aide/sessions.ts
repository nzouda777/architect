// Ouvre une session de chaque profil par les vrais écrans. Aucune porte dérobée : ni route, ni action, ni témoin fabriqué.
//
//   import { session } from "./aide/sessions";
//   test.use({ storageState: session("enseignant") });
//
// Les sessions sont ouvertes une fois par `sessions.setup.ts`, avant tous les tests. Un test qui ferme une session,
// supprime un compte ou change un accord ouvre la sienne avec `entrerParCourriel` et sa propre personne.
import { createOTP } from "@better-auth/utils/otp";
import { expect, type Page } from "@playwright/test";
import { encode } from "uqr";
import { base, eleveDemo, jetonNeuf, oublierLesEssais, sansDouble } from "./base";
import { lienRecu } from "./courriels";

export type ProfilTest = "enseignant" | "famille" | "ecole" | "eleve" | "admin";
/** Personnes de la démonstration derrière chaque profil. */
export const PERSONNES = { enseignant: "melanie.gagnon@exemple.ca", famille: "nadia@exemple.ca", ecole: "karim.haddad@exemple.ca", admin: "camille.tremblay@exemple.ca" } as const;
export const session = (p: ProfilTest) => `.sessions/${p}.json`;

const BOUTON = { enseignant: /^Enseignant/, famille: /^Parent/, ecole: /^École/ } as const;
/** Connexion d'un adulte : l'écran, le courriel, le lien. S'arrête là où l'application l'envoie. */
export async function entrerParCourriel(page: Page, courriel: string, espace: keyof typeof BOUTON = "enseignant", suite?: string) {
  await oublierLesEssais();
  // Même horloge que le serveur. Une marge ferait reprendre le lien d'une connexion précédente, déjà utilisé.
  const debut = Date.now();
  await page.goto(`/connexion${suite ? `?suite=${encodeURIComponent(suite)}` : ""}`);
  await page.getByRole("button", { name: BOUTON[espace] }).click();
  await page.getByLabel("Votre courriel").fill(courriel);
  await page.getByRole("button", { name: "Recevoir mon lien de connexion" }).click();
  await page.waitForURL("**/connexion/lien-envoye");
  await page.goto(await lienRecu(courriel, debut));
  await page.waitForURL((u) => !u.pathname.startsWith("/connexion/entrer"));
  expect(new URL(page.url()).pathname, "la connexion doit aboutir").not.toMatch(/^\/connexion/);
}

export async function codeDouble(secret: string, pas = 0): Promise<string> {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "")].map((c) => A.indexOf(c).toString(2).padStart(5, "0")).join("");
  const brut = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2))).toString("utf8");
  return createOTP(brut, { period: 30, digits: 6 }).hotp(Math.floor(Date.now() / 30_000) + pas);
}
/** Un membre de l'équipe : courriel, mise en place de la double vérification, premier code. */
export async function entrerEquipe(page: Page, courriel: string): Promise<{ secret: string; codes: string[] }> {
  await sansDouble(courriel);
  await entrerParCourriel(page, courriel);
  await page.waitForURL("**/admin/verification");
  await page.getByRole("button", { name: "Commencer" }).click();
  const secret = ((await page.getByText("Ou tapez cette clé").locator("span").textContent()) ?? "").trim();
  const codes = await page.getByRole("listitem").allTextContents();
  await page.getByText("Mes codes sont en lieu sûr").click();
  await page.getByRole("button", { name: "Entrer mon premier code" }).click();
  await page.getByLabel("Code").fill(await codeDouble(secret));
  await page.getByRole("button", { name: "Ouvrir l'administration" }).click();
  await page.waitForURL("**/admin");
  return { secret, codes };
}

/** Une carte neuve pour l'élève, montrée à la vraie caméra du navigateur : le test dessine l'image filmée. */
export async function montrerCarte(page: Page, eleveId: string, garderImage = false) {
  const { jeton, empreinte } = jetonNeuf();
  await base((c) =>
    c.query(`insert into student_credentials (student_id, card_hash) values ($1, $2) on conflict (student_id) do update set card_hash = $2${garderImage ? "" : ", image_hash = null, image_locked_at = null, failed_image_count = 0"}`, [eleveId, empreinte]),
  );
  await page.addInitScript(({ cases, taille }) => {
    // La page d'erreur du navigateur, sans réseau, n'a pas de caméra à remplacer.
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia = async () => {
      const toile = document.createElement("canvas");
      toile.width = toile.height = taille * 10;
      const d = toile.getContext("2d")!;
      const peindre = () => {
        d.fillStyle = "#fff";
        d.fillRect(0, 0, toile.width, toile.height);
        d.fillStyle = "#000";
        cases.forEach((l, y) => l.forEach((plein, x) => plein && d.fillRect(x * 10, y * 10, 10, 10)));
      };
      peindre();
      setInterval(peindre, 100);
      return toile.captureStream(10);
    };
  }, { cases: encode(`ARCHITECT:${jeton}`, { border: 4 }).data, taille: encode(`ARCHITECT:${jeton}`, { border: 4 }).size });
  await page.goto("/classe?carte=1");
  await page.waitForURL("**/classe/image");
}
export async function entrerEleve(page: Page, prenom: string, initiale: string, image = "Sapin") {
  await oublierLesEssais();
  await montrerCarte(page, await eleveDemo(prenom, initiale));
  await page.getByRole("button", { name: image }).click();
  await page.waitForURL(/\/eleve/);
}
/** Vérifie qu'un témoin de session existe et qu'aucun script ne le lit. */
export async function sessionInvisible(page: Page) {
  const temoins = (await page.context().cookies()).filter((c) => c.name.startsWith("__Host-"));
  expect(temoins.length).toBeGreaterThan(0);
  for (const c of temoins) expect(c, c.name).toMatchObject({ httpOnly: true, secure: true });
  expect(await page.evaluate(() => document.cookie)).not.toContain("__Host-");
}
