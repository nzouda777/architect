import { describe, expect, it } from "vitest";
import { leurres } from "@/jeux/calcul/regles";
import { ligneDroite, placerMots, trouverPartout } from "@/jeux/contenu/grille";
import { avancer, briquesDe, depart, rejouer } from "@/jeux/moteur";
import { BONUS_MAX, mots } from "@/jeux/mots/regles";
import { paires } from "@/jeux/paires/regles";
import { melangerPhrase, phrase } from "@/jeux/phrase/regles";
import { quiz } from "@/jeux/quiz/regles";
import { MODELES_JOUABLES, reglesDe } from "@/jeux/regles";
import { tri } from "@/jeux/tri/regles";
import { JEUX } from "@/server/db/demo/contenu";
import { JEUX_ARCHITECT, type Jeu } from "@/server/db/socle";
import { JOUEURS, jouerTout, sourceDe } from "../aide/joueurs";

const jouables = [...JEUX_ARCHITECT, ...JEUX].filter((x) => reglesDe(x.modele));
const archi = (modele: string) => sourceDe(JEUX_ARCHITECT.find((x) => x.modele === modele)!);
const src = (x: Partial<Jeu>) => sourceDe({ contenu: x.contenu, lignes: x.lignes ?? [] });

describe("chaque jeu, joué en entier", () => {
  it("chaque modèle a son joueur de test", () => expect(Object.keys(JOUEURS).sort()).toEqual([...MODELES_JOUABLES].sort()));

  it.each(jouables.map((x) => [x.cle, x] as const))("%s : tout juste donne tous les points", (cle, x) => {
    const r = reglesDe(x.modele)!;
    const { partie, j } = jouerTout(x.modele, sourceDe(x), cle);
    expect(partie.points).toBe(r.max(j));
    expect(partie.justes).toBe(r.questions(j));
    expect(partie.points % 5).toBe(0);
  });

  it.each(jouables.map((x) => [x.cle, x] as const))("%s : tout faux finit quand même, sans point retiré", (cle, x) => {
    const r = reglesDe(x.modele)!;
    const { partie, j } = jouerTout(x.modele, sourceDe(x), cle, { faux: 60 });
    expect(r.finie(j, partie.etat)).toBe(true);
    expect(partie.points).toBeGreaterThanOrEqual(0);
    expect(partie.points).toBeLessThanOrEqual(r.max(j));
    if (x.modele !== "mots") expect(partie.justes).toBeLessThan(r.questions(j));
  });

  it.each(jouables.map((x) => [x.cle, x] as const))("%s : reprise à chaque geste, la partie est la même", (cle, x) => {
    const r = reglesDe(x.modele)!;
    const s = sourceDe(x);
    const { gestes, partie } = jouerTout(x.modele, s, cle, { faux: 3 });
    // Ce que la base rend : du JSON.
    const enBase = JSON.parse(JSON.stringify(gestes)) as unknown[];
    let p = depart(r, r.lire(s, cle)!);
    for (let n = 0; n < gestes.length; n++) {
      const j = r.lire(s, cle)!;
      expect(rejouer(r, j, enBase.slice(0, n))).toEqual(p);
      p = avancer(r, j, p, gestes[n])!.partie;
    }
    expect(p).toEqual(partie);
    expect(avancer(r, r.lire(s, cle)!, p, gestes[0])).toBeNull();
  });

  it.each(jouables.map((x) => [x.cle, x] as const))("%s : un geste falsifié est refusé", (cle, x) => {
    const r = reglesDe(x.modele)!;
    const j = r.lire(sourceDe(x), cle)!;
    const bon = JOUEURS[x.modele]!.juste(j as never, r.debut(j) as never);
    for (const g of [{ ...bon, points: 1000 }, { ...bon, juste: true }, {}, null, "56", { choix: "inventé" }, { etal: "inventé" }, { carte: 99 }, { carte: -1 }, { carte: 0.5 }, { mots: ["inventé"] }, { de: -1, a: 3 }, { de: 0, a: 9999 }, { passer: true }, { finir: true }, { mot: "INVENTÉ" }, { coche: "inventé" }, { note: "inventé" }, { trou: 0, mot: "inventé" }, { train: ["a", "b", "c", "d"] }, { lieu: "inventé" }, { accuser: "inventé" }, { suite: "wagon 1" }, { mots: Array(500).fill("a") }]) expect(avancer(r, j, depart(r, j), g), JSON.stringify(g)).toBeNull();
  });
});

describe("les points", () => {
  it("10 au premier essai, 5 après une erreur", () => {
    const j = quiz.lire(archi("quiz"), "g")!;
    const un = avancer(quiz, j, depart(quiz, j), { choix: "Toronto" })!;
    expect(un.coup.retour).toEqual({ ton: "faux", message: { cle: "faux" }, explication: "La capitale est Ottawa, en Ontario." });
    expect(un.partie.points).toBe(0);
    const deux = avancer(quiz, j, un.partie, { choix: "Ottawa" })!;
    expect([deux.partie.points, deux.partie.justes, quiz.vue(j, deux.partie.etat).etages]).toEqual([5, 0, 1]);
    // La même erreur deux fois ne compte pas, et on ne passe pas une question sans l'essayer.
    expect(avancer(quiz, j, un.partie, { choix: "Toronto" })).toBeNull();
    expect(avancer(quiz, j, deux.partie, { passer: true })).toBeNull();
    expect(avancer(quiz, j, un.partie, { passer: true })!.partie).toMatchObject({ points: 0, etat: { rang: 1, etages: 0 } });
  });
  it("cinq points font une brique", () => expect([0, 5, 40, 55, 65].map(briquesDe)).toEqual([0, 1, 8, 11, 13]));

  it("mots : 10 du thème, 5 hors thème, cinq bonus au plus, dans les deux sens", () => {
    const bonus = ["ABC", "DEF", "GHI", "JKL", "MNO", "PQR"];
    const j = mots.lire(src({ contenu: { grille: "ABCDEFGHIJKLMNOPQRXXXXXXSAPINPICSEULEXXXMARDIXXXXXXXXXXXXXXXXXXX", colonnes: 8, bonus: [...bonus, "ABSENT", "SAPIN"] }, lignes: [["x1", "SAPIN"], ["x2", "PIC"], ["x3", "SEULE"], ["x4", "MARDI"]] }), "g")!;
    expect(j.bonus).not.toContain("ABSENT");
    expect(j.bonus).not.toContain("SAPIN");
    const [de, a] = [24, 28];
    expect(avancer(mots, j, depart(mots, j), { de: a, a: de })!.partie.points).toBe(10);
    expect(mots.max(j)).toBe(40 + Math.min(BONUS_MAX, j.bonus.length) * 5);
    const p = avancer(mots, j, depart(mots, j), { de, a })!;
    expect(avancer(mots, j, p.partie, { de, a })!.partie.points).toBe(10);
    expect(avancer(mots, j, p.partie, { finir: true })).toBeNull();
  });
  it("mots : un sixième mot bonus ne rapporte rien", () => {
    const six = ["LUNE", "PAIN", "SEL", "MUR", "BOL", "RIZ"];
    const theme = ["FEUILLE", "RACINE", "ARBRE", "SINGE"];
    const g = placerMots([...theme, ...six], "six");
    const j = mots.lire(src({ contenu: { ...g, bonus: six }, lignes: theme.map((m) => [m, m]) }), "g")!;
    let p = depart(mots, j);
    for (const m of six) {
      const c = trouverPartout(j, m)!;
      p = avancer(mots, j, p, { de: c[0], a: c.at(-1) })!.partie;
    }
    expect([p.points, mots.max(j)]).toEqual([25, 65]);
  });
  it("mots : avec des indices, le mot reste caché ; le montrer vaut un indice, 5 points", () => {
    const x = JEUX.find((y) => y.cle === "boreale-mots")!;
    const j = mots.lire(sourceDe(x), "g")!;
    const [premier, , castor] = j.mots;
    expect(JSON.stringify(mots.vue(j, mots.debut(j)))).not.toContain(premier!.mot);
    const montre = avancer(mots, j, depart(mots, j), { montrer: 0 })!;
    expect(montre.coup).toMatchObject({ trace: { genre: "indice", points: 0 }, retour: { message: { cle: "motMontre", valeurs: { mot: "MELEZE" } } } });
    expect(mots.vue(j, montre.partie.etat).mots.map((m) => m.mot).filter(Boolean)).toEqual(["MELEZE"]);
    expect(avancer(mots, j, montre.partie, { montrer: 0 })).toBeNull();
    const trouver = (p: typeof montre.partie, mot: string) => {
      const c = trouverPartout(j, mot)!;
      return avancer(mots, j, p, { de: c[0], a: c.at(-1) })!.partie;
    };
    const p = trouver(trouver(montre.partie, "MELEZE"), castor!.mot);
    expect([p.points, p.justes]).toEqual([15, 1]);
    // Un mot déjà écrit à l'écran n'a rien à montrer.
    const k = mots.lire(archi("mots"), "g")!;
    expect(avancer(mots, k, depart(mots, k), { montrer: 0 })).toBeNull();
  });
  it("paires : se tromper sur une carte connue compte, sur une carte inconnue non", () => {
    const j = paires.lire(archi("paires"), "g")!;
    const soeur = (n: number) => j.cartes.findIndex((c, i) => i !== n && c.paire === j.cartes[n]!.paire);
    const autre = [...j.cartes.keys()].find((i) => i !== 0 && i !== soeur(0))!;
    const jouer = (l: number[]) => rejouer(paires, j, l.map((carte) => ({ carte })))!;
    expect(jouer([0, autre]).etat).toMatchObject({ manquees: [] });
    expect(jouer([0, autre, soeur(0), autre, 0, autre]).etat).toMatchObject({ manquees: [j.cartes[0]!.paire] });
    expect(jouer([0, autre, 0, soeur(0)])).toMatchObject({ points: 10, justes: 1 });
    expect(rejouer(paires, j, [{ carte: 0 }, { carte: 0 }])).toBeNull();
  });
  it("tri et phrase : une erreur garde la question", () => {
    const j = tri.lire(archi("tri"), "g")!;
    expect(rejouer(tri, j, [{ etal: "Légumes" }, { etal: "Céréales" }, { etal: "Fruits" }])).toMatchObject({ points: 5, justes: 0, etat: { rang: 1, erreur: false } });
    const k = phrase.lire(archi("phrase"), "g")!;
    expect(avancer(phrase, k, depart(phrase, k), { mots: [] })!.coup.retour.message.cle).toBe("resteMots");
    expect(rejouer(phrase, k, [{ mots: k.phrases[0]!.mots }, { mots: "Les maçons construisent un grand mur".split(" ") }])).toMatchObject({ points: 5, etat: { rang: 1 } });
  });
});

describe("ce qui part au navigateur ne dit pas les réponses", () => {
  it.each(MODELES_JOUABLES)("%s", (modele) => {
    const r = reglesDe(modele)!;
    const s = archi(modele);
    const j = r.lire(s, "g")!;
    const vue = JSON.stringify(r.vue(j, r.debut(j)));
    const { lignes } = s;
    if (modele === "quiz" || modele === "calcul") {
      expect(vue).not.toContain(lignes[0]!.explanation!);
      expect(vue).not.toContain(lignes[1]!.prompt);
      expect(Object.keys(JSON.parse(vue).question)).toEqual(["texte", "choix", "eteints"]);
    }
    if (modele === "tri") expect(vue).not.toContain(lignes[1]!.prompt);
    if (modele === "paires") for (const l of lignes) expect(vue).not.toContain(l.prompt);
    if (modele === "phrase") expect(vue).not.toContain(lignes[0]!.answer);
    if (modele === "lettres") for (const l of lignes) expect(vue).not.toContain(l.answer);
    if (modele === "bingo") for (const l of lignes.slice(1)) expect(vue).not.toContain(l.prompt);
    if (modele === "cartes") for (const l of lignes) expect(vue).not.toContain(l.answer);
    // La banque montre les mots, mais ni où ils vont, ni lesquels sont en trop.
    if (modele === "trous") expect(JSON.parse(vue)).toMatchObject({ phrases: lignes.map(() => ({ mot: null })), banque: Array(6).fill({ place: false }) });
    if (modele === "frise") {
      for (const l of lignes) expect(vue).not.toContain(l.answer);
      expect(JSON.parse(vue).evenements).not.toEqual(lignes.map((l) => l.prompt));
    }
    if (modele === "carte") for (const l of lignes) expect(vue).not.toContain(`"${l.answer}"`);
    // Aucun indice avant de l'ouvrir : les suspects, eux, sont tous là.
    if (modele === "enquete") for (const l of lignes) expect(vue).not.toContain(l.prompt);
    if (modele === "mots") expect(vue).not.toContain("LUNE\"");
  });
});

describe("contenu généré", () => {
  it("la grille contient tous ses mots, en deux cents tirages", () => {
    for (let i = 0; i < 200; i++) {
      const l = ["FEUILLE", "RACINE", "ARBRE", "SINGE", "LIANE", "CASTOR", "HIBOU", "OURS"];
      const g = placerMots(l, `g${i}`);
      for (const m of l) expect(trouverPartout(g, m), m).not.toBeNull();
    }
  });
  it("lignes droites : huit sens, rien d'autre", () => {
    const g = { grille: "A".repeat(64), colonnes: 8 };
    expect(ligneDroite(g, 13, 31)).toEqual([13, 22, 31]);
    expect(ligneDroite(g, 31, 13)).toEqual([31, 22, 13]);
    expect(ligneDroite(g, 24, 56)).toEqual([24, 32, 40, 48, 56]);
    expect(ligneDroite(g, 0, 10)).toBeNull();
    expect(ligneDroite(g, 5, 5)).toBeNull();
    expect(ligneDroite(g, 0, 70)).toBeNull();
  });
  it("calcul : trois choix différents, une seule bonne réponse, même en fractions", () => {
    const valeur = (s: string) => (s.includes("/") ? Number(s.split("/")[0]) / Number(s.split("/")[1]) : Number(s));
    for (const r of ["0", "1", "9", "10", "63", "1/2", "2/4", "2/3", "2/15", "1/1"])
      for (let i = 0; i < 40; i++) {
        const l = leurres(r, [], `g${i}`);
        expect(l).toHaveLength(2);
        expect(new Set([r, ...l].map(valeur)).size, `${r} ${l.join(" ")}`).toBe(3);
        expect(l.every((x) => valeur(x) >= 0)).toBe(true);
      }
  });
  it("quiz et calcul : la bonne réponse est une fois dans les choix", () => {
    for (const x of jouables.filter((y) => y.modele === "quiz" || y.modele === "calcul")) {
      const j = reglesDe(x.modele)!.lire(sourceDe(x), "g") as { questions: { choix: string[]; reponse: string }[] };
      for (const q of j.questions) expect(q.choix.filter((c) => c === q.reponse)).toHaveLength(1);
    }
  });
  it("phrase : jamais déjà dans l'ordre", () => {
    for (let i = 0; i < 200; i++) for (const p of ["le chat dort", "a a b", "Le soleil brille après la pluie"]) expect(melangerPhrase(p, `g${i}`).join(" ")).not.toBe(p);
  });
  it("un contenu abîmé ne s'ouvre pas", () => {
    for (const m of MODELES_JOUABLES) {
      const r = reglesDe(m)!;
      expect(r.lire({ contenu: {}, lignes: [] }, "g")).toBeNull();
      expect(r.lire({ contenu: null, lignes: [{ id: "1", prompt: "", answer: "" }] }, "g")).toBeNull();
    }
    const s = archi("tri");
    expect(tri.lire({ ...s, lignes: s.lignes.map((l) => ({ ...l, answer: "Viandes" })) }, "g")).toBeNull();
    const q = archi("quiz");
    expect(quiz.lire({ ...q, lignes: q.lignes.map((l) => ({ ...l, choices: ["a", "b", "c"] })) }, "g")).toBeNull();
    expect(reglesDe("constructor")).toBeNull();
  });
});
