import { describe, expect, it } from "vitest";
import { direction, LIEUX } from "@/jeux/carte/lieux";
import { aRevoir } from "@/jeux/cartes/regles";
import { SCHEMAS } from "@/jeux/contenu/schemas";
import { creerEssai, MODELES_ESSAI } from "@/jeux/essai";
import { lireIndice, solutionUnique, SUSPECTS } from "@/jeux/enquete/indices";
import { melangerFrise } from "@/jeux/frise/regles";
import { avancer, depart, type Rejeu, type Source } from "@/jeux/moteur";
import { atelier, melangerLettres } from "@/jeux/lettres/regles";
import type { EtatPartie } from "@/jeux/partie";
import { MODELES_JOUABLES, reglesDe } from "@/jeux/regles";
import { JEUX_ARCHITECT } from "@/server/db/socle";
import { JOUEURS, jouerTout, sourceDe } from "../aide/joueurs";

// L'archipel du savoir : les règles propres à chaque jeu, reprises de reference/source/Arcade.dc.html.

const archi = (modele: string): Source => sourceDe(JEUX_ARCHITECT.find((x) => x.modele === modele)!);
/** Joue une suite de gestes et rend la partie, avec le dernier message. */
function jouer(modele: string, gestes: unknown[], source = archi(modele)) {
  const r = reglesDe(modele)!;
  const j = r.lire(source, "g")!;
  let p: Rejeu<unknown> = depart(r, j);
  let dernier: ReturnType<typeof avancer> = null;
  for (const g of gestes) {
    dernier = avancer(r, j, p, g);
    if (!dernier) throw new Error(`refusé : ${JSON.stringify(g)}`);
    p = dernier.partie;
  }
  const vue = r.vue(j, p.etat) as Record<string, unknown>;
  return { points: p.points, justes: p.justes, vue, retour: dernier?.coup.retour, coup: dernier?.coup, essayer: (g: unknown) => avancer(r, j, p, g), finie: r.finie(j, p.etat), max: r.max(j) };
}

describe("Atelier des lettres", () => {
  it("une erreur garde les premières lettres justes, puis le mot vaut 5 points", () => {
    const un = jouer("lettres", [{ mot: "MAÇNO" }]);
    expect(un).toMatchObject({ points: 0, vue: { debut: "MAÇ" }, retour: { ton: "faux", message: { cle: "lettresDebut", valeurs: { nombre: 3 } } } });
    expect(jouer("lettres", [{ mot: "NAÇMO" }]).retour?.message).toEqual({ cle: "lettresDebut", valeurs: { nombre: 0, premiere: "M" } });
    expect(jouer("lettres", [{ mot: "MAÇNO" }, { mot: "MAÇON" }])).toMatchObject({ points: 5, justes: 0, vue: { fait: 1, debut: "" }, retour: { message: { cle: "lettresBon", valeurs: { mot: "maçon" } } } });
    expect(jouer("lettres", [{ mot: "MAÇON" }])).toMatchObject({ points: 10, justes: 1 });
  });
  it("une lettre donnée vaut un indice ; toutes les lettres données finissent le mot à 5 points", () => {
    expect(jouer("lettres", [{ aide: "MNO" }])).toMatchObject({ points: 0, vue: { debut: "MA" }, retour: { message: { cle: "lettrePosee", valeurs: { lettre: "A" } } } });
    const donne = jouer("lettres", [{ aide: "" }, { aide: "M" }, { aide: "MA" }, { aide: "MAÇ" }, { aide: "MAÇO" }]);
    expect(donne).toMatchObject({ points: 5, justes: 0, vue: { fait: 1 }, retour: { message: { cle: "lettresDonne" } } });
  });
  it("le mot n'est jamais dans la vue, et ses lettres ne sont jamais déjà en ordre", () => {
    expect(JSON.stringify(jouer("lettres", []).vue)).not.toContain("MAÇON");
    for (let i = 0; i < 300; i++) for (const m of ["MAÇON", "LOL", "ÉTÉ"]) {
      const l = melangerLettres(m, `g${i}`);
      expect(l.join("")).not.toBe(m);
      expect([...l].sort()).toEqual([...m].sort());
    }
    expect(atelier.lire({ contenu: {}, lignes: [{ id: "1", prompt: "a", answer: "deux mots" }] }, "g")).toBeNull();
  });
});

describe("Fête du bingo", () => {
  it("une erreur laisse chercher, puis 5 points ; « Je ne l'ai pas » n'est juste que si la case manque", () => {
    expect(jouer("bingo", [{ coche: "18" }, { coche: "42" }])).toMatchObject({ points: 5, justes: 0, vue: { fait: 1, sorties: ["42"], reste: 3 } });
    expect(jouer("bingo", [{ absente: true }])).toMatchObject({ points: 0, retour: { message: { cle: "bouleLa" } } });
    const trois = jouer("bingo", [{ coche: "42" }, { coche: "24" }, { absente: true }]);
    expect(trois).toMatchObject({ points: 30, justes: 3, retour: { ton: "juste", message: { cle: "bouleAbsente" } } });
    expect(trois.essayer({ coche: "42" })).toBeNull();
  });
  it("la rangée de la maquette se remplit, et une carte sans solution ne s'ouvre pas", () => {
    expect(jouer("bingo", [{ coche: "42" }, { coche: "24" }, { absente: true }, { coche: "18" }, { absente: true }, { coche: "56" }])).toMatchObject({ points: 60, finie: true, vue: { reste: 0, boule: null } });
    const s = archi("bingo");
    const carte = (s.contenu as { carte: number[] }).carte;
    expect(SCHEMAS.bingo.safeParse({ contenu: { carte: carte.map((x) => (x === 18 ? 19 : x)) }, lignes: s.lignes.map(({ prompt, answer }) => ({ prompt, answer })) }).success).toBe(false);
  });
});

describe("Serre des souvenirs", () => {
  it("se tromper ne coûte rien ; le verso arrive quand la carte est retournée", () => {
    expect(jouer("cartes", []).vue).toMatchObject({ recto: "snow", verso: null });
    expect(jouer("cartes", [{ retourner: true }]).vue).toMatchObject({ verso: "neige" });
    expect(jouer("cartes", [{ retourner: true }, { note: "oublie" }])).toMatchObject({ points: 10, justes: 0, vue: { recto: "maple", verso: null } });
    expect(jouer("cartes", [{ retourner: true }]).essayer({ retourner: true })).toBeNull();
  });
  it("répétition espacée : 0, 2 et 7 jours, les oubliées d'abord", () => {
    const c = ["a", "b", "c", "d"].map((id) => ({ id }));
    const s = (ligne: string, note: string, jours: number) => ({ ligne, geste: { note }, jours });
    const ids = (m: ReturnType<typeof s>[]) => aRevoir(c, m).map((x) => x.id).join("");
    expect(ids([])).toBe("abcd");
    expect(ids([s("a", "trouve", 6), s("b", "hesite", 1), s("c", "oublie", 0)])).toBe("cd");
    expect(ids([s("a", "trouve", 7), s("b", "hesite", 2), s("c", "oublie", 0)])).toBe("cabd");
    expect(ids(["a", "b", "c", "d"].map((x) => s(x, "trouve", 0)))).toBe("abcd");
  });
});

describe("Grand livre de la mer", () => {
  it("les phrases se prennent dans tous les sens ; un mot placé ne sert plus", () => {
    const p = jouer("trous", [{ trou: 3, mot: "blanc" }, { trou: 1, mot: "sons" }, { trou: 1, mot: "mammifère" }]);
    expect(p).toMatchObject({ points: 15, justes: 1, vue: { fait: 2 } });
    for (const g of [{ trou: 3, mot: "blanc" }, { trou: 0, mot: "blanc" }]) expect(p.essayer(g)).toBeNull();
  });
  it("une phrase sans trou, avec deux trous, ou deux fois le même mot ne s'ouvre pas", () => {
    const l = (prompt: string, answer: string) => ({ prompt, answer });
    const bon = [l("Un ______.", "a"), l("Deux ______.", "b"), l("Trois ______.", "c")];
    const ouvre = (lignes: object[], contenu = {}) => SCHEMAS.trous.safeParse({ contenu, lignes }).success;
    expect(ouvre(bon)).toBe(true);
    expect(ouvre(bon, { intrus: ["a"] })).toBe(false);
    for (const x of [l("Trois.", "c"), l("___ et ___", "c"), l("Trois ______.", "a")]) expect(ouvre([...bon.slice(0, 2), x])).toBe(false);
  });
});

describe("Gare du temps", () => {
  const l = archi("frise").lignes.map((x) => x.prompt);
  const inverse = [l[1], l[0], ...l.slice(2)];
  it("10 par wagon juste au premier départ, 5 ensuite ; les dates n'arrivent qu'avec les wagons justes", () => {
    const un = jouer("frise", [{ train: inverse }]);
    expect(un).toMatchObject({ points: 30, justes: 3, finie: false, retour: { message: { cle: "friseBilan", valeurs: { nombre: 3 } } } });
    expect(un.vue.wagons).toEqual([null, null, { texte: l[2], date: "1867" }, { texte: l[3], date: "1885" }, { texte: l[4], date: "1965" }]);
    expect(jouer("frise", [{ train: inverse }, { train: l }])).toMatchObject({ points: 40, justes: 3, finie: true });
    expect(jouer("frise", [{ train: l }])).toMatchObject({ points: 50, justes: 5, finie: true, max: 50 });
    // Un wagon déjà juste ne se rouvre pas.
    expect(un.essayer({ train: [l[0], l[1], l[3], l[2], l[4]] })).toBeNull();
  });
  it("jamais déjà en ordre ; des dates pareilles ou à l'envers ne s'ouvrent pas", () => {
    for (let i = 0; i < 300; i++) expect(melangerFrise(["a", "b", "c", "d"], `g${i}`).join("")).not.toBe("abcd");
    const f = (d: string[]) => SCHEMAS.frise.safeParse({ contenu: {}, lignes: d.map((answer, i) => ({ prompt: `e${i}`, answer })) }).success;
    expect([f(["1", "2", "3", "4"]), f(["1", "3", "2", "4"]), f(["1", "2", "2", "4"]), f(["matin", "midi", "soir", "nuit"])]).toEqual([true, false, false, true]);
  });
});

describe("Baie des cartes", () => {
  it("une erreur dit où l'on est et de quel côté chercher", () => {
    expect(jouer("carte", [{ lieu: "MB" }])).toMatchObject({ points: 0, retour: { message: { cle: "lieuPas", valeurs: { lieu: "le Manitoba", vers: "ouest" } } } });
    const p = jouer("carte", [{ lieu: "MB" }, { lieu: "BC" }]);
    expect(p).toMatchObject({ points: 5, vue: { trouves: ["BC"], cible: "Québec" } });
    expect(p.essayer({ lieu: "BC" })).toBeNull();
    expect([direction("QC", "NU"), direction("BC", "QC"), direction("NU", "ON")]).toEqual(["ouest", "est", "sud"]);
    expect(Object.keys(LIEUX)).toHaveLength(13);
  });
});

describe("Musée des énigmes", () => {
  const ouvrir = [0, 1, 2, 3].map((indice) => ({ indice }));
  it("on accuse après tous les indices ; une erreur coûte un indice, pas plus", () => {
    expect(jouer("enquete", ouvrir.slice(0, 3)).essayer({ accuser: "Théo" })).toBeNull();
    expect(jouer("enquete", ouvrir).essayer({ indice: 0 })).toBeNull();
    expect(jouer("enquete", [...ouvrir, { accuser: "Théo" }])).toMatchObject({ points: 40, justes: 4, finie: true });
    const rose = jouer("enquete", [...ouvrir, { accuser: "Rose" }]);
    expect(rose).toMatchObject({ points: 0, finie: false, retour: { message: { cle: "contredit", valeurs: { nom: "Rose", numero: 30 } } } });
    expect(jouer("enquete", [...ouvrir, { accuser: "Rose" }, { accuser: "Milo" }, { accuser: "Théo" }])).toMatchObject({ points: 30, justes: 3, finie: true });
  });
  it("les indices se lisent, et une seule personne reste", () => {
    const essai = (texte: string, n: number) => lireIndice(texte)?.(n);
    expect([essai("Son numéro est impair.", 7), essai("Son numéro est pair.", 7), essai("Son numéro est un multiple de 5.", 25), essai("Son numéro est plus grand que 9.", 9)]).toEqual([true, false, true, false]);
    for (const x of ["Il porte un chapeau.", "Son numéro n’est pas pair.", "Son numéro est pair et plus petit que 30."]) expect(lireIndice(x), x).toBeNull();
    const l = archi("enquete").lignes.map((x) => x.prompt);
    expect(solutionUnique(SUSPECTS, l, "Théo")).toBe(true);
    expect(solutionUnique(SUSPECTS, l, "Hugo")).toBe(false);
    expect(solutionUnique(SUSPECTS, l.slice(0, 2), "Théo")).toBe(false);
  });
});

describe("essai public", () => {
  it("les treize jeux ont leur essai", () => expect([...MODELES_ESSAI].sort()).toEqual([...MODELES_JOUABLES].sort()));
  it.each(MODELES_ESSAI)("%s : se joue en entier dans la page, avec les mêmes points", async (modele) => {
    const source = archi(modele);
    const e = creerEssai(modele, source);
    let p = (await e.ouvrir({ modele })).donnees;
    const { regles, juste } = JOUEURS[modele]!;
    const j = regles.lire(source, p.partie)!;
    let q = depart(regles, j);
    expect((await e.jouer({ partie: p.partie, seq: 5, geste: {} })).donnees.etat).toBe("impossible");
    while (p.etat === "en_cours") {
      const geste = juste(j as never, q.etat as never);
      q = avancer(regles, j, q, geste)!.partie;
      p = (await e.jouer({ partie: p.partie, seq: p.seq, geste })).donnees as EtatPartie;
      expect(p).toMatchObject({ points: q.points, seq: q.gestes });
    }
    expect(p.fin).toMatchObject({ max: p.points, libre: true });
  });
});

describe("jeux écrits par le moteur IA (src/server/ia/schemas.ts)", () => {
  const source = (contenu: object, lignes: [string, string][]): Source => ({ contenu, lignes: lignes.map(([prompt, answer], i) => ({ id: `l${i}`, prompt, answer })) });
  const long = (s: string, n: number) => s.padEnd(n, "e");
  const nom = long("Jacques-", 40);
  const FORMES: [string, Source][] = [
    ["trous", source({ intrus: [] }, [["Le ______ a un tronc.", "chêne"], [long("Il boit par ses ______ et _ ", 160), "racines"], ["L’hiver, il perd ses ______.", "feuilles"]])],
    ["trous", source({ intrus: ["sel", "roche", long("mot", 40)] }, Array.from({ length: 8 }, (_, i) => [`Phrase ${i} : ______.`, `mot${i}`]))],
    ["frise", source({}, [["Arrivée des Vikings", "985"], [long("Fondation de Québec ", 120), "1608"], ["Fondation de Montréal", "1642"], ["Confédération", "1867"]])],
    ["carte", source({}, ["BC", "NB", "PE", "NT", "YT", "NU", "NL", "SK"].map((c, i) => [`Indice ${i}`, c]))],
    ["enquete", source({ suspects: { Castor: 1, [nom]: 2, Loutre: 3 } }, [["Cet animal est impair.", nom], ["Il vit près de l’eau.", nom], ["Il est plus petit que 3 pommes.", nom]])],
    ["enquete", source({ suspects: { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6 } }, ["un", "deux", "trois", "quatre"].map((x) => [x, "F"]))],
  ];
  it.each(FORMES)("%s : s'ouvre et se joue en entier", (modele, s) => {
    const { partie, j } = jouerTout(modele, s, "ia");
    const r = reglesDe(modele)!;
    expect(r.finie(j, partie.etat)).toBe(true);
    expect(partie.points).toBe(r.max(j));
  });
  it("enquête : un rang n'est ni montré ni opposé à un indice", () => {
    const p = jouer("enquete", [{ indice: 0 }, { indice: 1 }, { indice: 2 }, { accuser: "Castor" }], FORMES[4]![1]);
    expect(p.retour?.message.cle).toBe("accuseNon");
    expect(p.vue.suspects).toEqual(["Castor", nom, "Loutre"].map((x) => ({ nom: x, numero: null })));
  });
});
