import { randomUUID } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { base, oublierLesEssais } from "./aide/base";
import { prete } from "./aide/prete";
import { entrerParCourriel, montrerCarte } from "./aide/sessions";

// Les parties : parcours 22 de docs/flows.md, puis chaque jeu au doigt sur 390 px et au clavier. Classe, enseignante, parent et élève neufs.
// Le test connaît les réponses par la base ; la page, elle, ne les a pas.

const bouton = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const lien = (page: Page, name: string | RegExp) => page.getByRole("link", { name, exact: typeof name === "string" });
const titre = (page: Page, name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
const violations: string[] = [];
const surveiller = (page: Page) => {
  page.on("console", (m) => /Content Security Policy|Hydration|hydrat|MISSING_MESSAGE|FORMATTING_ERROR/i.test(m.text()) && violations.push(m.text()));
  page.on("pageerror", (e) => violations.push(e.message));
};
test.beforeEach(async ({ page }) => {
  // Un élève fait au plus 120 gestes par minute. Ces parties s'enchaînent bien plus vite.
  await oublierLesEssais();
  violations.length = 0;
  surveiller(page);
});
test.afterEach(() => expect(violations).toEqual([]));

const id = { prof: randomUUID(), parent: randomUUID(), classe: randomUUID(), eleve: randomUUID(), defi: randomUUID() };
const marque = id.prof.slice(0, 8);
const [courrielProf, courrielParent] = [`rose.${marque}@exemple.ca`, `paul.${marque}@exemple.ca`];
const etat = `.sessions/jeux-${marque}.json`;
const JEUX = { mots: "foret-des-mots", quiz: "phare-du-savoir", calcul: "tour-de-calcul", tri: "marche-du-tri", paires: "ferme-des-paires", phrase: "pont-des-phrases" } as const;
type Modele = keyof typeof JEUX;
const MODELES = Object.keys(JEUX) as Modele[];
const MOTS: Record<string, [number, number]> = { FEUILLE: [16, 22], RACINE: [33, 38], ARBRE: [1, 5], SINGE: [24, 56], LIANE: [43, 47], LUNE: [52, 55], PAIN: [57, 60], SEL: [13, 31] };

type Lignes = { prompt: string; answer: string }[];
const lignesDe = (modele: Modele) => base(async (c) => (await c.query<Lignes[number]>("select i.prompt, i.answer #>> '{}' as answer from game_items i join game_versions v on v.id = i.game_version_id join games g on g.id = v.game_id where g.owner_id is null and g.template_slug = $1 and g.grade is null order by i.position", [modele])).rows);
const guide = (page: Page) => page.locator("p[aria-live]");
const points = (page: Page, n: number) => expect(page.locator("header").getByText(`${n} points`)).toBeVisible();

/** Comment toucher : du doigt, ou au clavier seulement. */
type Main = (page: Page, nom: string | RegExp) => Promise<void>;
const doigt: Main = (page, nom) => bouton(page, nom).first().tap();
/** Avance avec Tab jusqu'au bouton, comme une personne sans souris, puis Entrée. */
const clavier: Main = async (page, nom) => {
  const cible = bouton(page, nom).first();
  await expect(cible).toBeVisible();
  for (let i = 0; i < 90; i++) {
    if (await cible.evaluate((e) => e === document.activeElement)) return page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
  }
  throw new Error(`« ${nom} » ne s'atteint pas au clavier`);
};
/** Les cases de la grille se parcourent aux flèches. */
async function allerCase(page: Page, n: number) {
  const ici = () => page.evaluate(() => Number(document.activeElement?.getAttribute("data-n") ?? -1));
  for (let i = 0; i < 90 && (await ici()) < 0; i++) await page.keyboard.press("Tab");
  let x = await ici();
  while (x !== n) {
    const [dx, dy] = [(n % 8) - (x % 8), Math.floor(n / 8) - Math.floor(x / 8)];
    await page.keyboard.press(dx > 0 ? "ArrowRight" : dx < 0 ? "ArrowLeft" : dy > 0 ? "ArrowDown" : "ArrowUp");
    x = await ici();
  }
  await page.keyboard.press("Enter");
}

/** Joue juste jusqu'à la fin. `erreur` : une erreur d'abord. Rend les points attendus. */
async function jouerJuste(page: Page, modele: Modele, main: Main, erreur = false): Promise<number> {
  const lignes = await lignesDe(modele);
  const perdu = erreur && modele !== "mots" && modele !== "paires" ? 5 : 0;
  if (modele === "quiz" || modele === "calcul") {
    for (const [i, l] of lignes.entries()) {
      await expect(page.getByText(l.prompt, { exact: true })).toBeVisible();
      if (erreur && i === 0) {
        const faux = (await page.locator("main button").allTextContents()).find((x) => x !== l.answer)!;
        await main(page, faux);
        await expect(guide(page)).toContainText("Pas tout à fait.");
        await expect(guide(page)).toContainText("Essaie encore, ou continue.");
        await expect(bouton(page, `${faux}, déjà essayé`)).toBeVisible();
      }
      await main(page, l.answer);
      await expect(guide(page)).toHaveText("Exact ! La tour monte.");
      await main(page, "Continuer");
    }
  } else if (modele === "tri") {
    const etals = [...new Set(lignes.map((l) => l.answer))];
    for (const [i, l] of lignes.entries()) {
      await expect(page.locator("main [aria-live]")).toHaveText(l.prompt);
      if (erreur && i === 0) {
        await main(page, new RegExp(`^${etals.find((e) => e !== l.answer)},`));
        await expect(guide(page)).toHaveText(`${l.prompt} ne va pas ici. Essaie un autre étal.`);
      }
      await main(page, new RegExp(`^${l.answer},`));
    }
  } else if (modele === "phrase") {
    for (const [i, l] of lignes.entries()) {
      const mots = l.answer.split(" ");
      await expect(page.getByRole("group", { name: `Phrase ${i + 1} sur ${lignes.length}` })).toBeVisible();
      if (erreur && i === 0) {
        await main(page, mots[1]!);
        await main(page, "Traverser le pont");
        await expect(guide(page)).toHaveText("Il reste des mots à poser.");
        await main(page, `Retirer ${mots[1]}`);
      }
      for (const m of mots) await main(page, m);
      await main(page, "Traverser le pont");
    }
  } else if (modele === "paires") {
    const cartes = page.locator("main button");
    const n = lignes.length * 2;
    const vues = new Map<number, string>();
    const soeur = (x: string) => lignes.find((l) => l.prompt === x)?.answer ?? lignes.find((l) => l.answer === x)!.prompt;
    const retourner = async (i: number) => {
      await main(page, `Carte cachée ${i + 1}`);
      // La dernière carte finit la partie : le plateau disparaît.
      await expect(cartes.nth(i).filter({ hasText: /^\?$/ })).toHaveCount(0);
      if (vues.size < n) vues.set(i, (await cartes.nth(i).textContent())!);
    };
    // Voir toutes les cartes, deux par deux, puis les réunir.
    for (let i = 0; i < n; i += 2) for (const k of [i, i + 1]) if ((await cartes.nth(k).textContent()) === "?") await retourner(k);
    for (const [i, nom] of [...vues]) {
      const [a, b] = [i, [...vues].find(([, x]) => x === soeur(nom))![0]];
      if (a > b || (await page.getByRole("heading", { level: 2 }).count()) || (await cartes.nth(a).getAttribute("data-etat")) === "gagnee") continue;
      // La carte d'avant peut encore être ouverte : la toucher à nouveau la garde.
      if (await cartes.nth(a).evaluate((e) => e.getAttribute("data-etat") === "ouverte")) await main(page, nom);
      else await retourner(a);
      if ((await cartes.nth(b).textContent()) !== "?") await main(page, soeur(nom));
      else await retourner(b);
    }
  } else {
    const deuxBouts = async (a: number, b: number) => {
      if (main === clavier) {
        await allerCase(page, a);
        await allerCase(page, b);
      } else for (const k of [a, b]) await page.locator(`[data-n="${k}"]`).tap();
    };
    if (erreur) {
      await deuxBouts(0, 2);
      await expect(guide(page)).toHaveText("Pas de mot ici. Essaie encore !");
    }
    const tous = Object.entries(MOTS);
    for (const [i, [mot, [a, b]]] of tous.entries()) {
      await deuxBouts(a, b);
      if (i < tous.length - 1) await expect(guide(page)).toHaveText(i < 5 ? `Bravo, ${mot} !` : `Mot bonus : ${mot} !`);
      if (i === 4) await expect(bouton(page, "Terminer")).toBeVisible();
    }
    return 65;
  }
  return lignes.length * 10 - perdu;
}
const fin = async (page: Page, n: number) => {
  await expect(page.getByRole("heading", { level: 2, name: `Ta maison gagne ${n / 5} briques` })).toBeVisible();
  // Le clavier et le lecteur d'écran repartent du résultat.
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused();
  await points(page, n);
};
const depasse = (page: Page) =>
  page.evaluate(() => {
    const large = document.documentElement.clientWidth;
    return [...document.querySelectorAll("header a, header h1, header div, header + div p, main button, main p, main h2, main a, main span")].filter((e) => e.getBoundingClientRect().right > large + 1).map((e) => e.textContent?.slice(0, 40)).concat(document.documentElement.scrollWidth > large ? ["page"] : []);
  });

test.describe("les parties", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(() =>
    base(async (c) => {
      const q = (s: string, v: unknown[] = []) => c.query(s, v);
      await q("insert into users (id, name, display_name, email, email_verified, spaces) values ($1, 'Rose Roy', 'Mme Roy', $2, true, '{enseignant}'), ($3, 'Paul Zed', null, $4, true, '{famille}')", [id.prof, courrielProf, id.parent, courrielParent]);
      await q("insert into classes (id, name, grade, school_year, created_by) values ($1, '3e J', 3, '2026-2027', $2)", [id.classe, id.prof]);
      await q("insert into class_teachers (class_id, user_id) values ($1, $2)", [id.classe, id.prof]);
      await q("insert into students (id, first_name, last_initial, grade, origin, created_by, avatar, pseudo) values ($1, 'Milo', 'Z.', 3, 'classe', $2, '{\"style\":1,\"casque\":\"blanc\"}', $3)", [id.eleve, id.prof, `Lynx-${marque}`]);
      await q("insert into enrollments (class_id, student_id) values ($1, $2)", [id.classe, id.eleve]);
      await q("insert into guardianships (user_id, student_id) values ($1, $2)", [id.parent, id.eleve]);
      await q("insert into consents (student_id, scope, granted, version_id, signer_name) select $1, s, true, (select id from consent_versions order by version desc limit 1), 'Parent' from unnest(array['compte', 'partage']) s", [id.eleve]);
      await q("insert into assignments (id, class_id, created_by, title, game_id, status, opens_at, due_at, max_attempts) select $1, $2, $3, 'Calcul du matin', g.id, 'ouvert', now() - interval '1 day', now() + interval '3 days', 1 from games g where g.owner_id is null and g.title = 'La tour de calcul'", [id.defi, id.classe, id.prof]);
      await q("insert into assignment_targets (assignment_id, class_id, student_id) values ($1, $2, $3)", [id.defi, id.classe, id.eleve]);
    }),
  );
  test.afterAll(() =>
    base(async (c) => {
      await c.query("delete from students where id = $1", [id.eleve]);
      await c.query("delete from classes where id = $1", [id.classe]);
      await c.query("delete from users where id = any($1)", [[id.prof, id.parent]]);
    }),
  );
  const ouvrir = async (browser: Browser, o: Parameters<Browser["newContext"]>[0] = {}) => {
    const page = await (await browser.newContext({ storageState: etat, ...o })).newPage();
    surveiller(page);
    return page;
  };
  const tactile = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };

  test("l'élève entre", async ({ page }) => {
    await oublierLesEssais();
    await montrerCarte(page, id.eleve);
    await bouton(page, "Sapin").click();
    await page.waitForURL(/\/eleve/);
    await page.context().storageState({ path: etat });
  });

  for (const modele of MODELES)
    test(`${modele} : une partie au doigt sur 390 px, avec une erreur`, async ({ browser }) => {
      test.setTimeout(90_000);
      const page = await ouvrir(browser, tactile);
      await page.goto("/eleve");
      await page.goto(`/eleve/jeux/${JEUX[modele]}`);
      await prete(page);
      await points(page, 0);
      await bouton(page, "Commencer").tap();
      await expect(guide(page)).toBeVisible();
      expect(await depasse(page)).toEqual([]);
      const n = await jouerJuste(page, modele, doigt, true);
      await fin(page, n);
      const [a] = await base(async (c) => (await c.query("select a.status, a.points, a.max_points, b.delta from attempts a join games g on g.id = a.game_id left join brick_ledger b on b.attempt_id = a.id where a.student_id = $1 and g.template_slug = $2 order by a.started_at desc limit 1", [id.eleve, modele])).rows);
      expect(a).toMatchObject({ status: "terminee", points: n, delta: n / 5 });
      await lien(page, "Choisir une autre île").tap();
      await titre(page, "Où pars-tu jouer ?");
      await page.context().close();
    });

  for (const modele of MODELES)
    test(`${modele} : une partie au clavier seulement`, async ({ browser }) => {
      test.setTimeout(90_000);
      const page = await ouvrir(browser);
      await page.goto(`/eleve/jeux/${JEUX[modele]}`);
      await prete(page);
      await clavier(page, "Commencer");
      await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
      const n = await jouerJuste(page, modele, clavier);
      await fin(page, n);
      await page.context().close();
    });

  test("quitte au milieu, reprend au même endroit sur un autre appareil, puis recommence", async ({ browser }) => {
    let page = await ouvrir(browser);
    await page.goto("/eleve/jeux/marche-du-tri");
    await prete(page);
    await bouton(page, "Commencer").click();
    await bouton(page, /^Fruits,/).click();
    await points(page, 10);
    await lien(page, "Retour aux îles").click();
    await titre(page, "Où pars-tu jouer ?");
    await page.context().close();
    page = await ouvrir(browser, tactile);
    await page.goto("/eleve/jeux/marche-du-tri");
    await prete(page);
    await expect(page.getByText("Ta partie t'attend, là où tu l'as laissée.")).toBeVisible();
    await bouton(page, "Reprendre").tap();
    await points(page, 10);
    await expect(page.locator("main [aria-live]")).toHaveText("Avoine");
    await expect(bouton(page, "Fruits, 1 produit")).toBeVisible();
    await page.reload();
    await prete(page);
    await bouton(page, "Recommencer").tap();
    await expect(page.locator("main [aria-live]")).toHaveText("Pomme");
    await points(page, 0);
    expect(await base(async (c) => (await c.query("select a.status, a.points from attempts a join games g on g.id = a.game_id where a.student_id = $1 and g.template_slug = 'tri' order by a.started_at desc limit 2", [id.eleve])).rows)).toEqual([{ status: "en_cours", points: 0 }, { status: "abandonnee", points: 0 }]);
    await page.context().close();
  });

  test("une coupure de réseau ne perd aucun geste, et le geste ne compte qu'une fois", async ({ browser }) => {
    const page = await ouvrir(browser);
    await page.goto("/eleve/jeux/marche-du-tri");
    await prete(page);
    await bouton(page, "Reprendre").click();
    await expect(page.locator("main [aria-live]")).toHaveText("Pomme");
    // Le serveur reçoit le geste, mais sa réponse se perd en route.
    await page.route("**/eleve/jeux/**", async (r) => {
      if (r.request().method() !== "POST") return r.continue();
      await r.fetch();
      await r.abort();
    });
    await bouton(page, /^Fruits,/).click();
    await expect(page.getByRole("alert").filter({ hasText: "Pas de réseau. Ton geste n'est pas perdu." })).toBeVisible();
    await page.unroute("**/eleve/jeux/**");
    await bouton(page, "Réessayer").click();
    await expect(page.locator("main [aria-live]")).toHaveText("Avoine");
    await points(page, 10);
    await expect(page.getByText("Pas de réseau.")).toHaveCount(0);
    await page.context().close();
  });

  test("un devoir fini est fait pour l'élève, l'enseignante et le parent", async ({ browser, page }) => {
    test.setTimeout(90_000);
    const e = await ouvrir(browser);
    await e.goto("/eleve");
    await expect(e.getByText("Mission de 3e J")).toBeVisible();
    await lien(e, "Partir en mission").click();
    await lien(e, "Jouer maintenant").click();
    await e.waitForURL(`**/eleve/jeux/tour-de-calcul?defi=${id.defi}`);
    await prete(e);
    await expect(e.getByText("C'est ton dernier essai.").or(e.getByText("Il te reste 1 essai."))).toBeVisible();
    await bouton(e, "Commencer").click();
    await fin(e, await jouerJuste(e, "calcul", (p, nom) => bouton(p, nom).first().click(), true));
    // Un seul essai permis : pas de bouton qui ne mènerait à rien.
    await expect(bouton(e, "Rejouer")).toHaveCount(0);
    await e.goto(`/eleve/defis/${id.defi}`);
    await expect(e.getByText(/45 points sur 50|45 sur 50/)).toBeVisible();
    await expect(lien(e, "Jouer maintenant")).toHaveCount(0);
    await e.goto(`/eleve/jeux/tour-de-calcul?defi=${id.defi}`);
    await titre(e, "Tu as fait tous tes essais");
    await e.goto("/eleve");
    await expect(e.getByText("Mission de 3e J")).toHaveCount(0);
    await e.context().close();

    await entrerParCourriel(page, courrielProf);
    await page.goto(`/enseignant/defis/${id.defi}`);
    await expect(page.getByText("3e J, 1 élève sur 1 a fini")).toBeVisible();
    await expect(page.getByText("1 élève a mis « 54 »")).toBeVisible();
    await page.context().clearCookies();
    await entrerParCourriel(page, courrielParent, "famille");
    await page.goto("/famille");
    await expect(page.locator("main")).toContainText("1 sur 1");
  });

  test("ce qui est fermé le dit, sans rien montrer", async ({ browser }) => {
    const page = await ouvrir(browser);
    for (const [adresse, texte] of [[`marche-du-tri?defi=${randomUUID()}`, "Ce jeu n'est pas ici"], ["marche-du-tri?jeu=abc", "Ce jeu n'est pas ici"], [`marche-du-tri?defi=${id.defi}`, "Ce jeu n'est pas ici"], ["fete-du-bingo", ""], ["constructor", ""]] as const) {
      await page.goto(`/eleve/jeux/${adresse}`);
      if (texte) await titre(page, texte);
      else await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(bouton(page, "Commencer")).toHaveCount(0);
    }
    await base((c) => c.query("insert into play_limits (student_id, school_day_minutes, weekend_minutes) values ($1, 15, 15)", [id.eleve]));
    await base((c) => c.query("insert into play_time (student_id, day, activity, minutes) values ($1, (now() at time zone 'America/Toronto')::date, 'jeu', 60) on conflict (student_id, day, class_id, activity) do update set minutes = 60", [id.eleve]));
    await page.goto("/eleve/jeux/marche-du-tri");
    await page.waitForURL("**/eleve/pause");
    await base((c) => c.query("delete from play_limits where student_id = $1", [id.eleve]));
    await page.context().close();
  });

  test("à 320 px, et avec les plus grands textes, rien ne dépasse", async ({ browser }) => {
    test.setTimeout(120_000);
    await oublierLesEssais();
    const page = await ouvrir(browser, { viewport: { width: 320, height: 640 } });
    const mesurer = async (quoi: string) => expect.soft(await depasse(page), quoi).toEqual([]);
    for (const grand of [false, true]) {
      if (grand) await base((c) => c.query("insert into student_settings (student_id, easy_letters, high_contrast, text_size) values ($1, true, true, 'tres_grande') on conflict (student_id) do update set easy_letters = true, high_contrast = true, text_size = 'tres_grande'", [id.eleve]));
      for (const modele of MODELES) {
        await page.setViewportSize({ width: grand ? 390 : 320, height: 640 });
        await page.goto(`/eleve/jeux/${JEUX[modele]}`);
        await prete(page);
        await mesurer(`${modele}, accueil`);
        await bouton(page, /^(Commencer|Reprendre)$/).click();
        await expect(guide(page)).toBeVisible();
        await mesurer(`${modele}, partie`);
      }
    }
    await base((c) => c.query("delete from student_settings where student_id = $1", [id.eleve]));
    await page.context().close();
  });

  test("mode calme : rien ne bouge ; sons éteints : aucun son ; voix : la question est lue", async ({ browser }) => {
    await base((c) => c.query("insert into student_settings (student_id, less_motion, sounds, read_aloud) values ($1, true, false, true)", [id.eleve]));
    const page = await ouvrir(browser);
    await page.addInitScript(() => {
      const [dits, sons]: [string[], number[]] = [[], []];
      Object.assign(window, { dits, sons, SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
      Object.defineProperty(window, "speechSynthesis", { value: Object.assign(new EventTarget(), { getVoices: () => [{ lang: "fr-CA", localService: true }], cancel: () => {}, speak: (u: { text: string; onend: () => void }) => (dits.push(u.text), setTimeout(() => u.onend(), 2)) }) });
      const Vrai = window.AudioContext;
      window.AudioContext = class extends Vrai { constructor() { super(); sons.push(1); } };
    });
    await page.goto("/eleve/jeux/marche-du-tri");
    await prete(page);
    await bouton(page, /^(Commencer|Reprendre)$/).click();
    await expect(guide(page)).toBeVisible();
    const produit = page.locator("main [aria-live]");
    const nom = (await produit.textContent())!;
    const lu = () => page.evaluate(() => (window as unknown as { dits: string[] }).dits.join(" "));
    await expect.poll(lu).toContain(nom);
    const bonne = (await lignesDe("tri")).find((l) => l.prompt === nom)!.answer;
    await bouton(page, new RegExp(`^${bonne},`)).click();
    await expect(guide(page)).toHaveText("Bien rangé !");
    await expect.poll(lu).toContain("Bien rangé !");
    expect(await page.evaluate(() => (window as unknown as { sons: number[] }).sons.length)).toBe(0);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
    await base((c) => c.query("update student_settings set sounds = true where student_id = $1", [id.eleve]));
    await page.reload();
    await prete(page);
    await bouton(page, "Reprendre").click();
    await bouton(page, /^Légumes,/).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { sons: number[] }).sons.length)).toBe(1);
    await base((c) => c.query("delete from student_settings where student_id = $1", [id.eleve]));
    await page.context().close();
  });
});
