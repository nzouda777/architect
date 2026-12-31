// Une petite classe neuve par fichier de parcours : enseignante, parent, deux élèves. Rien de la démonstration ne bouge.
import { randomUUID } from "node:crypto";
import { expect, type Browser, type Page } from "@playwright/test";
import { base, oublierLesEssais } from "./base";
import { montrerCarte } from "./sessions";

export function petiteClasse(nom: string) {
  const id = { prof: randomUUID(), parent: randomUUID(), classe: randomUUID(), milo: randomUUID(), lina: randomUUID() };
  const marque = id.prof.slice(0, 8);
  const courriels = { prof: `rose.${marque}@exemple.ca`, parent: `paul.${marque}@exemple.ca` };
  const etats = { milo: `.sessions/${nom}-milo-${marque}.json`, lina: `.sessions/${nom}-lina-${marque}.json` };
  const pseudos = { milo: `Lynx-${marque}`, lina: `Ours-${marque}` };
  const creer = () =>
    base(async (c) => {
      const q = (s: string, v: unknown[] = []) => c.query(s, v);
      await q("insert into users (id, name, display_name, email, email_verified, spaces) values ($1, 'Rose Roy', 'Mme Roy', $2, true, '{enseignant}'), ($3, 'Paul Zed', null, $4, true, '{famille}')", [id.prof, courriels.prof, id.parent, courriels.parent]);
      await q("insert into classes (id, name, grade, school_year, created_by) values ($1, '4e J', 4, '2026-2027', $2)", [id.classe, id.prof]);
      await q("insert into class_teachers (class_id, user_id) values ($1, $2)", [id.classe, id.prof]);
      await q("insert into students (id, first_name, last_initial, grade, origin, created_by, avatar, pseudo) values ($1, 'Milo', 'Z.', 4, 'classe', $3, '{\"style\":1,\"casque\":\"blanc\"}', $4), ($2, 'Lina', 'B.', 4, 'classe', $3, '{\"style\":2,\"casque\":\"bleu\"}', $5)", [id.milo, id.lina, id.prof, pseudos.milo, pseudos.lina]);
      await q("insert into enrollments (class_id, student_id) values ($1, $2), ($1, $3)", [id.classe, id.milo, id.lina]);
      await q("insert into guardianships (user_id, student_id) values ($1, $2)", [id.parent, id.milo]);
      await q("insert into consents (student_id, scope, granted, version_id, signer_name) select e, s, true, (select id from consent_versions order by version desc limit 1), 'Parent' from unnest(array['compte', 'partage']) s, unnest($1::uuid[]) e", [[id.milo, id.lina]]);
    });
  const effacer = () =>
    base(async (c) => {
      await c.query("delete from tournaments where class_id = $1", [id.classe]);
      await c.query("delete from students where id = any($1)", [[id.milo, id.lina]]);
      await c.query("delete from classes where id = $1", [id.classe]);
      await c.query("delete from users where id = any($1)", [[id.prof, id.parent]]);
    });
  const entrer = async (page: Page, qui: "milo" | "lina") => {
    await oublierLesEssais();
    await montrerCarte(page, id[qui]);
    await page.getByRole("button", { name: "Sapin", exact: true }).click();
    await page.waitForURL(/\/eleve/);
    await page.context().storageState({ path: etats[qui] });
  };
  return { id, marque, courriels, etats, pseudos, creer, effacer, entrer };
}

export const tactile = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
export const etroit = { viewport: { width: 320, height: 640 } };

/** Tout ce qu'une page ne doit jamais dire à la console. `finir` échoue s'il y en a. */
export function veilleur() {
  const violations: string[] = [];
  const surveiller = (page: Page) => {
    page.on("console", (m) => /Content Security Policy|Hydration|hydrat|MISSING_MESSAGE|FORMATTING_ERROR/i.test(m.text()) && violations.push(m.text()));
    page.on("pageerror", (e) => violations.push(e.message));
    return page;
  };
  const ouvrir = async (browser: Browser, etat: string, o: Parameters<Browser["newContext"]>[0] = {}) => surveiller(await (await browser.newContext({ storageState: etat, ...o })).newPage());
  return { surveiller, ouvrir, finir: () => expect(violations.splice(0)).toEqual([]) };
}

/** Rien ne sort de l'écran, et chaque bouton se touche du doigt. */
export async function tientDansLEcran(page: Page) {
  const r = await page.evaluate(() => ({
    large: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    petits: [...document.querySelectorAll<HTMLElement>("main button, main a")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.innerText.slice(0, 30)),
  }));
  expect(r).toEqual({ large: 0, petits: [] });
}

/** Avance avec Tab jusqu'au bouton ou au lien, comme une personne sans souris, puis Entrée. */
export async function auClavier(page: Page, nom: string | RegExp, role: "button" | "link" = "button") {
  const cible = page.getByRole(role, { name: nom, exact: typeof nom === "string" }).first();
  await expect(cible).toBeEnabled();
  for (let i = 0; i < 90; i++) {
    if (await cible.evaluate((e) => e === document.activeElement)) return page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
  }
  throw new Error(`« ${String(nom)} » ne s'atteint pas au clavier`);
}
