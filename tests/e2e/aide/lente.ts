import type { Page } from "@playwright/test";

/** Un réseau d'école : la page est affichée, ses scripts n'arrivent qu'à l'appel de la fonction rendue. */
export async function pageLente(page: Page, adresse: string): Promise<() => void> {
  let laisser = () => {};
  const feu = new Promise<void>((suite) => (laisser = suite));
  await page.route(/\/_next\/static\/.*\.js/, async (r) => {
    await feu;
    await r.continue();
  });
  await page.goto(adresse, { waitUntil: "domcontentloaded" });
  return laisser;
}
