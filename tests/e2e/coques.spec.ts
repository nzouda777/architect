import { expect, test } from "@playwright/test";

// Les coques et les composants qu'elles contiennent, au plus petit écran. Demande un serveur lancé avec FIDELITE=1.
for (const coque of ["enseignant", "famille", "ecole", "administration", "eleve"]) {
  test(`à 320 px, rien ne dépasse de la coque ${coque}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    expect((await page.goto(`/ref/composants/${coque}`))?.status()).toBe(200);
    const mesure = await page.evaluate(() => {
      const large = document.documentElement.clientWidth;
      const defile = (e: Element) => /auto|scroll/.test(getComputedStyle(e).overflowX);
      const nom = (e: Element) => `${e.tagName} ${e.textContent?.slice(0, 40)}`;
      const tout = [...document.body.querySelectorAll<HTMLElement>("*")].filter((e) => e.getClientRects().length && !e.closest("svg, script"));
      const hors = tout.filter((e) => {
        const r = e.getBoundingClientRect();
        if (r.right <= large + 0.5 && r.left >= -0.5) return false;
        for (let p = e.parentElement; p; p = p.parentElement) if (defile(p)) return false;
        return true;
      });
      // Un mot plus large que son bouton ne se voit pas avec les boîtes seules.
      const coupes = tout.filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && !defile(e));
      return { defile: document.documentElement.scrollWidth - large, hors: hors.map(nom), coupes: coupes.map(nom) };
    });
    expect(mesure).toEqual({ defile: 0, hors: [], coupes: [] });
  });
}
