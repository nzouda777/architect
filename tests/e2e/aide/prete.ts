import type { Page } from "@playwright/test";

/** Attend que React ait pris la page en main. Un clic plus tôt envoie le formulaire sans JavaScript, et l'action ne part pas. */
export const prete = (page: Page) =>
  page.waitForFunction(() => {
    const e = document.querySelector("main button, main a, main form");
    return e !== null && Object.keys(e).some((k) => k.startsWith("__reactFiber"));
  });
