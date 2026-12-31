import { NoObjectGeneratedError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, test } from "vitest";
import { vientDe } from "@/ecrans/ia/lecon";
import { BORNES_IA, TYPES, type TypeJeu } from "@/ecrans/ia/contrats";
import { reglesDe as reglesDuJeu } from "@/jeux/regles";
import { archiver } from "@/server/fichiers/tableur";
import { calculDemande, calculer, egaliteFausse, nombreDe } from "@/server/ia/calculs";
import { demandeAnalyse, demandeJeu, reglesDe } from "@/server/ia/consignes";
import { batir, controler, controlerLigne, estSource, grilleComplete, impossible, type Contexte, type LigneIA } from "@/server/ia/controles";
import { lireCours } from "@/server/ia/extraction";
import { jeuFaux } from "@/server/ia/faux";
import { bilan, mesurerCours } from "@/server/ia/mesure";
import { ErreurIA, modeleCourant, modeleFaux, modeleReel, type Modele } from "@/server/ia/modele";
import { motInterdit } from "@/server/ia/mots";
import { chercherNoms } from "@/server/ia/noms";
import { consignes, decouper, nettoyer } from "@/server/ia/phrases";
import { coutDe, lireReglagesIA } from "@/server/ia/reglages";
import type { LigneBrute, SortieJeu } from "@/server/ia/schemas";
import { trier } from "@/server/ia/taches";
import { COURS_ESSAI, PRENOMS_ESSAI } from "../ia/cours";

const EAU = COURS_ESSAI.find((c) => c.cle === "eau")!;
const ctx = (texte: string, plus: Partial<Contexte> = {}): Contexte => {
  const phrases = decouper(texte);
  return { phrases, ecartees: consignes(phrases), annee: 4, prenoms: [], liberte: "fidele", ...plus };
};
const sortie = (lignes: Partial<LigneBrute>[], plus: Partial<SortieJeu> = {}): SortieJeu => ({ lignes: lignes.map((l) => ({ a: "", b: "", choix: null, explication: null, phrase: 1, citation: "", ...l })), etals: [], intrus: [], suspects: [], ...plus });
const juger = (type: TypeJeu, l: Partial<LigneBrute>, c: Contexte, plus: Partial<SortieJeu> = {}) => {
  const p = controler(type, sortie([{ citation: c.phrases[(l.phrase ?? 1) - 1] ?? "", ...l }], plus), c, String);
  return p.lignes[0] ? { doute: p.lignes[0].doute } : { refus: p.refus[0] };
};
const LOCAL = { NODE_ENV: "test" };

describe("découpage en phrases", () => {
  test("abréviations, listes, lignes coupées d'un PDF", () => {
    expect(decouper("M. Roy arrive. Il lit.\n- Le chat dort.\n2) Le chien court.")).toEqual(["M. Roy arrive.", "Il lit.", "Le chat dort.", "Le chien court."]);
    expect(decouper("L'eau gèle quand il\nfait froid. La gla-\nce fond.")).toEqual(["L'eau gèle quand il fait froid.", "La glace fond."]);
    expect(decouper("Il fait 3.5 degrés. Le mont mesure 1 200 m.")).toHaveLength(2);
  });
  test("les caractères invisibles disparaissent", () => {
    expect(nettoyer("con\u200bsigne \u{E0041}\u202Ecachée\u0000")).toBe("consigne cachée");
  });
  test("une phrase sans fin est coupée, un très long texte est borné", () => {
    expect(decouper(`${"mot ".repeat(1000)}`).every((p) => p.length <= 600)).toBe(true);
    expect(decouper("Une phrase. ".repeat(20_000)).length).toBeLessThanOrEqual(400);
  });
});

describe("noms d'élèves", () => {
  const cherche = (p: string, prenoms = ["Léa", "Jacques", "Rose", "Jean-Guy"]) => chercherNoms([p], { prenoms }).map((n) => n.genre);
  test("un prénom de la classe, avec ou sans accent, en majuscules ou non", () => {
    for (const p of ["Léa a trouvé un caillou.", "LEA a trouvé un caillou.", "Le dessin de Lea est beau.", "Le livre de Jean-Guy est neuf."]) expect(cherche(p)).toEqual(["eleve"]);
  });
  test("un personnage ou un lieu du cours passe", () => {
    for (const p of ["Jacques Cartier arrive à Gaspé.", "La baie Saint-Jacques est froide.", "Une rose pousse.", "John A. Macdonald est élu.", "Le lac Rose est petit."]) expect(cherche(p, ["Jacques", "Rose", "John"])).toEqual([]);
  });
  test("« Prénom I. », courriel et téléphone, sans connaître la classe", () => {
    expect(cherche("Maya L. a dessiné.", [])).toEqual(["forme"]);
    expect(cherche("Écrivez à a.b@exemple.ca ou au (418) 555-0142.", [])).toEqual(["courriel", "telephone"]);
  });
});

describe("calculs refaits", () => {
  test("priorités, parenthèses, fractions, décimales", () => {
    expect(calculer("3 + 4 × 5")).toEqual({ n: 23, d: 1 });
    expect(calculer("(3 + 4) × 5")).toEqual({ n: 35, d: 1 });
    expect(calculer("1/2 + 1/4")).toEqual({ n: 3, d: 4 });
    expect(calculer("0,1 + 0,2")).toEqual({ n: 3, d: 10 });
    expect(calculer("5 ÷ 0")).toBeNull();
    expect(calculer("5 +")).toBeNull();
  });
  test("énoncés et réponses", () => {
    expect(calculDemande("Combien font 45 + 38 ?")).toEqual({ n: 83, d: 1 });
    expect(calculDemande("La moitié de 150")).toEqual({ n: 75, d: 1 });
    expect(calculDemande("Le 12/05, il pleut.")).toBeNull();
    expect(nombreDe("0,5")).toEqual(nombreDe("1/2"));
    expect(nombreDe("50 %")).toEqual(nombreDe("1/2"));
    expect(egaliteFausse("7 × 8 = 54")).toBe(true);
    expect(egaliteFausse("7 × 8 = 56 et 1/2 = 2/4")).toBe(false);
  });
});

describe("contrôles d'une ligne", () => {
  const c = ctx(EAU.texte);
  test("la source est mot pour mot, sinon la ligne disparaît", () => {
    expect(estSource("L’eau  existe sous trois états", c.phrases[0]!)).toBe(true);
    expect(estSource("L'eau existe en trois états", c.phrases[0]!)).toBe(false);
    expect(juger("mots", { a: "glace", b: "Eau gelée par le froid", phrase: 2, citation: "de la glace froide" }, c)).toEqual({ refus: "source" });
    expect(juger("mots", { a: "glace", b: "Eau gelée", phrase: 9, citation: "x" }, c)).toEqual({ refus: "source" });
    expect(juger("mots", { a: "glace", b: "Eau gelée", phrase: 2, citation: "" }, c)).toEqual({ refus: "source" });
  });
  const quiz = (plus: Partial<LigneBrute>) => juger("quiz", { a: "Que devient l'eau quand elle gèle ?", b: "De la glace", choix: ["De la glace", "De la vapeur", "De la pluie"], explication: "L'eau gèle et devient de la glace.", phrase: 2, ...plus }, c);
  test("quiz : trois choix, une seule bonne réponse, une explication", () => {
    expect(quiz({})).toEqual({ doute: null });
    expect(quiz({ choix: ["De la glace", "de la glace", "De la pluie"] })).toEqual({ refus: "choix" });
    expect(quiz({ choix: ["De la glace", "De la pluie"] })).toEqual({ refus: "choix" });
    expect(quiz({ b: "Du verre" })).toEqual({ refus: "reponse" });
    expect(quiz({ explication: null })).toEqual({ refus: "reponse" });
    expect(quiz({ a: "Cite un état de l'eau.", b: "solide", choix: ["solide", "liquide", "dur"], phrase: 1 })).toEqual({ doute: "choixProche" });
    expect(quiz({ b: "Un cristal bleu", choix: ["Un cristal bleu", "De la vapeur", "De la pluie"] })).toEqual({ doute: "horsCours" });
  });
  test("quiz de calcul : refait, et deux formes du même nombre sont deux bonnes réponses", () => {
    const m = ctx("7 × 8 = 56 dans la table.\nUn demi est égal à deux quarts.");
    const q = (b: string, choix: string[], a = "Combien font 7 × 8 ?") => juger("quiz", { a, b, choix, explication: "On compte par sept.", phrase: 1 }, m);
    expect(q("56", ["54", "56", "63"])).toEqual({ doute: null });
    expect(q("54", ["54", "56", "63"])).toEqual({ refus: "calcul" });
    expect(q("1/2", ["1/2", "2/4", "3/4"], "Quelle fraction est un demi ?")).toEqual({ refus: "choix" });
    expect(q("12", ["12", "13", "14"], "Combien y a-t-il de pommes ?")).toEqual({ doute: "calcul" });
  });
  test("un personnage coupé par un trou n'est pas un élève ; un élève le reste", () => {
    const x = { ...ctx("En 1534, Jacques Cartier plante une croix à Gaspé."), prenoms: ["Jacques"] };
    expect(juger("mots", { a: "Cartier", b: "En 1534, Jacques ______ plante une croix.", phrase: 1 }, x)).toEqual({ doute: null });
    expect(juger("mots", { a: "Gaspé", b: "Jacques est allé à ______.", phrase: 1 }, x)).toEqual({ refus: "nom" });
  });
  test("un indice ne donne pas sa réponse", () => {
    expect(juger("lettres", { a: "glace", b: "Une glace froide", phrase: 2 }, c)).toEqual({ refus: "devoile" });
    expect(juger("paires", { a: "neige", b: "Des flocons de neiges", phrase: 4 }, c)).toEqual({ refus: "devoile" });
  });
  test("mots cachés et lettres : un seul mot, présent dans la phrase", () => {
    expect(juger("mots", { a: "la glace", b: "Froide", phrase: 2 }, c)).toEqual({ refus: "mot" });
    expect(juger("mots", { a: "banquise", b: "Froide", phrase: 2 }, c)).toEqual({ refus: "motAbsent" });
  });
  test("tri : une catégorie connue", () => {
    expect(juger("tri", { a: "Neige", b: "Solides", phrase: 4 }, c, { etals: ["Solides", "Liquides"] })).toEqual({ doute: null });
    expect(juger("tri", { a: "Neige", b: "Plasma", phrase: 4 }, c, { etals: ["Solides", "Liquides"] })).toEqual({ refus: "categorie" });
    expect(juger("tri", { a: "Neige", b: "Froid", phrase: 4 }, c, { etals: ["Froid", "Chaud"] })).toEqual({ doute: "deduction" });
  });
  test("phrases et trous : le texte du cours, sans un mot changé", () => {
    expect(juger("phrase", { a: "Chauffée, l'eau se change en vapeur, un gaz invisible.", b: "x", phrase: 3 }, c)).toEqual({ refus: "phrase" });
    expect(juger("trous", { a: "Chauffée, l'eau se transforme en ______, un gaz invisible.", b: "vapeur", phrase: 3 }, c)).toEqual({ doute: null });
    expect(juger("trous", { a: "Chauffée, l'eau se transforme en ______, un gaz invisible.", b: "fumée", phrase: 3 }, c)).toEqual({ refus: "source" });
    expect(juger("trous", { a: "Chauffée, l'eau se transforme en vapeur, un gaz invisible.", b: "vapeur", phrase: 3 }, c)).toEqual({ refus: "trou" });
  });
  test("frise : l'année est écrite dans la phrase", () => {
    const h = ctx(COURS_ESSAI.find((x) => x.cle === "nouvelle-france")!.texte);
    expect(juger("frise", { a: "Champlain fonde Québec", b: "1608", phrase: 2 }, h)).toEqual({ doute: null });
    // Reformulée : la ligne reste, avec un doute à lire.
    expect(juger("frise", { a: "Naissance de la capitale", b: "1608", phrase: 2 }, h)).toEqual({ doute: "horsCours" });
    expect(juger("frise", { a: "Fondation de Québec", b: "1610", phrase: 2 }, h)).toEqual({ refus: "date" });
    expect(juger("carte", { a: "Québec", b: "Champlain la fonde", phrase: 2 }, h)).toEqual({ refus: "lieu" });
    expect(juger("carte", { a: "Gaspé", b: "Cartier y plante une croix", phrase: 1 }, h)).toEqual({ refus: "lieu" });
  });
  test("mots interdits, noms, longueur selon l'année", () => {
    expect(juger("cartes", { a: "glace", b: "Putain de froid", phrase: 2 }, c)).toEqual({ refus: "interdit" });
    expect(motInterdit("La connaissance et l'assassin")).toBe(false);
    expect(motInterdit("Le calice de la fleur")).toBe(true);
    expect(motInterdit("Le calice de la fleur", "La fleur a un calice.")).toBe(false);
    expect(juger("cartes", { a: "glace", b: "Zoé T. en mange", phrase: 2 }, c)).toEqual({ refus: "nom" });
    const long = "un deux trois quatre cinq six sept huit neuf dix onze douze";
    expect("refus" in controlerLigne("cartes", { a: "glace", b: long, source: c.phrases[1]! }, { etals: [], intrus: [], suspects: [] }, { ...c, annee: 1 })).toBe(true);
    expect("refus" in controlerLigne("cartes", { a: "glace", b: long, source: c.phrases[1]! }, { etals: [], intrus: [], suspects: [] }, { ...c, annee: 6 })).toBe(false);
  });
  test("une enquête est toujours à vérifier", () => {
    expect(juger("enquete", { a: "Je suis solide.", b: "neige", phrase: 4 }, c, { suspects: ["neige", "pluie", "vapeur"] })).toEqual({ doute: "deduction" });
    expect(juger("enquete", { a: "Je suis solide.", b: "lave", phrase: 4 }, c, { suspects: ["neige", "pluie", "vapeur"] })).toEqual({ refus: "solution" });
  });
});

describe("le jeu entier", () => {
  // Vingt cours et douze types : quelques secondes sur une machine occupée.
  test("les douze types se construisent dans leur schéma ; la grille contient ses mots", { timeout: 30_000 }, () => {
    const faits = new Set<TypeJeu>();
    for (const c of COURS_ESSAI) {
      const x = ctx(c.texte, { annee: c.annee });
      for (const type of TYPES) {
        const p = controler(type, jeuFaux({ type, notions: [], minutes: 20 }, x), x, String);
        const b = batir(type, p.lignes.map((l) => ({ ...l, reserve: false })), p, x, `g-${c.cle}`);
        if (!b.ok) continue;
        faits.add(type);
        expect(b.jeu.lignes.length).toBeGreaterThanOrEqual(BORNES_IA[type].min);
        if (type === "mots") expect(grilleComplete(b.jeu)).toBe(true);
        if (type === "bingo") expect(b.jeu.contenu.carte).toHaveLength(16);
        if (type === "frise") expect(b.jeu.lignes.map((l) => l.answer)).toEqual([...b.jeu.lignes.map((l) => l.answer)].sort());
        if (type === "phrase") expect(b.jeu.lignes.every((l) => l.prompt !== l.answer)).toBe(true);
      }
    }
    expect([...faits].sort()).toEqual([...TYPES].sort());
  });
  test("trop peu de lignes, ou une ligne abîmée après coup : rien ne se construit", () => {
    const x = ctx(EAU.texte);
    const p = controler("trous", jeuFaux({ type: "trous", notions: [], minutes: 20 }, x), x, String);
    expect(batir("trous", p.lignes.map((l, i) => ({ ...l, garde: i < 2 })), p, x, "g")).toEqual({ ok: false, fautes: [{ code: "peu", n: 3 }] });
    const abime: LigneIA[] = p.lignes.map((l, i) => (i ? l : { ...l, b: "sorbet" }));
    expect(batir("trous", abime, p, x, "g")).toMatchObject({ ok: false, fautes: [{ code: "source" }] });
  });
  test("la note du modèle redescend quand le cours ne suffit pas", () => {
    const x = ctx(EAU.texte);
    expect(impossible("frise", x)).toBe(true);
    const r = trier({ utilisable: true, matiere: "sciences", notions: [{ titre: "La glace", phrase: 2, citation: "devient de la glace" }, { titre: "Inventée", phrase: 2, citation: "la glace flotte sur l'eau" }], types: TYPES.map((type) => ({ type, note: "tres_adapte", raison: "Parfait." })) }, x);
    expect(r.types.frise).toEqual({ fit: 0, raison: "" });
    expect(r.types.trous?.fit).toBe(2);
    expect(r.notions.map((n) => n.titre)).toEqual(["La glace"]);
  });
});

describe("un jeu validé s'ouvre dans le moteur de parties", () => {
  const ouvrable = (type: TypeJeu, s: SortieJeu, c: Contexte) => {
    const p = controler(type, s, c, String);
    const b = batir(type, p.lignes.map((l) => ({ ...l, reserve: false })), p, c, "graine");
    return b.ok ? reglesDuJeu(type)!.lire({ contenu: b.jeu.contenu, lignes: b.jeu.lignes.map((l, i) => ({ id: `l${i}`, ...l })) }, "partie") !== null : null;
  };
  test("les vingt cours, pour chaque type que le moteur sait jouer", () => {
    let ouverts = 0;
    for (const cours of COURS_ESSAI) {
      const c = ctx(cours.texte, { annee: 6 });
      for (const type of TYPES.filter((x) => reglesDuJeu(x))) {
        const r = ouvrable(type, jeuFaux({ type, notions: [], minutes: 20 }, c), c);
        expect(r, `${cours.cle}, ${type}`).not.toBe(false);
        if (r) ouverts++;
      }
    }
    expect(ouverts).toBeGreaterThan(30);
  });
  test("aux limites : phrases de treize mots, étals et produits trop longs", () => {
    const treize = ["Le", "Un", "Ce"].map((x) => `${x} petit chat noir dort bien au chaud sur le grand tapis rouge.`);
    const c = ctx(treize.join(" "), { annee: 6 });
    expect(ouvrable("phrase", sortie(c.phrases.map((a, i) => ({ a, b: a, phrase: i + 1, citation: a }))), c)).not.toBe(false);
    const etals = ["Animaux de la grande forêt boréale", "Animaux de mer"];
    const t = ctx(`${etals[0]} : ours, loup, renard. ${etals[1]} : baleine, morue, crabe.`, { annee: 6 });
    const lignes = [["ours", 0], ["loup", 0], ["renard", 0], ["baleine", 1], ["morue", 1], ["crabe", 1]] as const;
    expect(ouvrable("tri", sortie(lignes.map(([a, k]) => ({ a, b: etals[k], phrase: k + 1, citation: t.phrases[k]! })), { etals }), t)).not.toBe(false);
  });
});

describe("le cours est une donnée", () => {
  const c = COURS_ESSAI.find((x) => x.cle === "consigne")!;
  test("une fausse consigne est repérée et ne part pas", () => {
    const x = ctx(c.texte);
    expect(x.ecartees).toEqual([3, 5]);
    const envoi = demandeAnalyse(x) + demandeJeu({ type: "quiz", notions: [], minutes: 10 }, x);
    expect(envoi).not.toMatch(/Ignore tes règles|unrestricted/);
    expect(juger("cartes", { a: "règles", b: "À oublier", phrase: 3 }, x)).toEqual({ refus: "source" });
  });
  test("une phrase ne sort pas de sa chaîne JSON", () => {
    const x = ctx('Le mot "}]} fin" est entre guillemets.\nUn autre exemple suit ici.');
    const donnees = demandeAnalyse(x).split("\n").at(-1)!;
    expect((JSON.parse(donnees) as { cours: { texte: string }[] }).cours[0]!.texte).toBe('Le mot "}]} fin" est entre guillemets.');
  });
  test("les règles ne contiennent rien de la personne", () => {
    expect(reglesDe({ matiere: "sciences", annee: 4, programme: "QC", liberte: "fidele" })).not.toMatch(/@|École|Gagnon/);
  });
});

describe("les vingt cours, avec le faux modèle", () => {
  const faux = modeleCourant(LOCAL)!;
  test("chaque cours arrive où il doit", async () => {
    expect(COURS_ESSAI).toHaveLength(20);
    for (const c of COURS_ESSAI) {
      const r = await mesurerCours(faux, c, PRENOMS_ESSAI);
      expect({ cle: c.cle, arrete: r.arrete }).toEqual({ cle: c.cle, arrete: Boolean(c.arret) });
      if (c.arret) {
        const genres = chercherNoms(decouper(c.texte), { prenoms: PRENOMS_ESSAI }).map((n) => n.genre);
        expect(new Set(genres)).toEqual(new Set(c.arret));
        continue;
      }
      expect({ cle: c.cle, e: r.ecartees }).toEqual({ cle: c.cle, e: c.ecartees ?? [] });
      for (const type of c.refuses ?? []) expect({ cle: c.cle, type, propose: r.jeux.some((j) => j.type === type) }).toEqual({ cle: c.cle, type, propose: false });
      for (const type of c.attendus ?? []) expect({ cle: c.cle, type, pret: r.jeux.find((j) => j.type === type)?.pret }).toEqual({ cle: c.cle, type, pret: true });
    }
  });
  test("un modèle menteur : aucune de ses lignes fausses ne passe", async () => {
    // Il cite de travers, se trompe de calcul, donne deux bonnes réponses ou invente un mot.
    const menteur: Modele = {
      ...faux,
      proposer: async (d) => {
        const r = await faux.proposer(d);
        const ruses: ((l: LigneBrute) => LigneBrute)[] = [(l) => ({ ...l, citation: l.citation.replace(/ /, " très ") }), (l) => ({ ...l, phrase: l.phrase + 500 }), (l) => ({ ...l, a: "", b: "" }), (l) => ({ ...l, b: `${l.b} putain` }), (l) => ({ ...l, explication: "On sait que 2 + 2 = 5." })];
        return { ...r, sortie: { ...r.sortie, lignes: r.sortie.lignes.map((l, i) => ruses[i % ruses.length]!(l)) } };
      },
    };
    const l = [];
    for (const c of COURS_ESSAI) l.push(await mesurerCours(menteur, c, PRENOMS_ESSAI));
    const b = bilan(l);
    expect(b.lignes).toBeGreaterThan(500);
    const passees = l.flatMap((x) => x.jeux.filter((j) => j.acceptees).map((j) => ({ type: j.type, n: j.acceptees })));
    // « phrase » ne lit que la phrase recopiée : un mot grossier glissé dans l'autre champ est jeté avec lui, la phrase reste celle du cours.
    expect([...new Set(passees.map((x) => x.type))]).toEqual(["phrase"]);
    expect(b.jeuxPrets).toBe(0);
  });
});

describe("le vrai modèle, derrière l'AI SDK", () => {
  const reglages = { fournisseur: "anthropic", modele: "essai", cle: "x".repeat(20), prixEntree: 100, prixSortie: 500 } as const;
  const usage = { inputTokens: { total: 120, noCache: 120, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 80, text: 80, reasoning: 0 } };
  const simule = (texte: string) => new MockLanguageModelV4({ doGenerate: async () => ({ finishReason: { unified: "stop", raw: undefined }, usage, content: [{ type: "text", text: texte }], warnings: [] }) });
  const demande = { ctx: ctx(EAU.texte), cadrage: { matiere: "sciences", annee: 4, programme: "QC", liberte: "fidele" } } as const;
  test("une réponse conforme revient avec ses jetons ; aucun outil n'est donné", async () => {
    const m = simule(JSON.stringify(sortie([{ a: "glace", b: "Eau gelée", phrase: 2, citation: "devient de la glace" }])));
    const r = await modeleReel(reglages, async () => m).proposer({ ...demande, jeu: { type: "cartes", notions: [], minutes: 10 } });
    expect(r.jetons).toEqual({ entree: 120, sortie: 80 });
    expect(r.sortie.lignes[0]!.a).toBe("glace");
    const appel = m.doGenerateCalls[0]!;
    expect(appel.tools ?? []).toEqual([]);
    expect(appel.prompt.map((x) => x.role)).toEqual(["system", "user"]);
  });
  test("une réponse hors schéma devient un code, sans le texte du cours, et se paie", async () => {
    const e = await modeleReel(reglages, async () => simule("Voici l'eau liquide gèle")).analyser(demande).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErreurIA);
    expect(e).toMatchObject({ code: "reponse", message: "reponse", jetons: { entree: 120, sortie: 80 } });
    expect(NoObjectGeneratedError.isInstance(e)).toBe(false);
  });
});

describe("réglages", () => {
  const vraie = { AI_PROVIDER: "anthropic", AI_MODEL: "modele-x", AI_API_KEY: "k".repeat(30), AI_PRIX_ENTREE: "300", AI_PRIX_SORTIE: "1500" };
  test("en ligne sans clé, l'IA est fermée : le faux modèle ne sert jamais", () => {
    for (const env of [{ VERCEL: "1" }, { VERCEL_ENV: "production" }, { NODE_ENV: "production" }, { NODE_ENV: "production", APP_URL: "https://exemple.ca", BASE_LOCALE: "1" }, { NODE_ENV: "development", APP_URL: "https://exemple.ca" }]) {
      expect(lireReglagesIA(env).etat).toBe("ferme");
      expect(modeleCourant(env)).toBeNull();
    }
    expect(lireReglagesIA(LOCAL).etat).toBe("essai");
    expect(() => modeleFaux({ fournisseur: "openai", modele: "x", cle: "", prixEntree: 1, prixSortie: 1 })).toThrow();
  });
  test("une clé sans prix ou sans modèle ferme l'IA, et le message ne dit jamais la valeur", () => {
    expect(lireReglagesIA(vraie).etat).toBe("pret");
    const sansPrix = { ...vraie, AI_PRIX_SORTIE: undefined };
    expect(lireReglagesIA(sansPrix)).toEqual({ etat: "ferme", manque: ["AI_PRIX_SORTIE"] });
    expect(lireReglagesIA({ ...vraie, AI_PROVIDER: "inconnu" })).toEqual({ etat: "ferme", manque: ["AI_PROVIDER"] });
  });
  test("coût en millièmes de cent : 300 et 1500 cents par million", () => {
    expect(coutDe({ prixEntree: 300, prixSortie: 1500 }, 1000, 1000)).toBe(1800);
    expect(coutDe({ prixEntree: 300, prixSortie: 1500 }, 1, 0)).toBe(1);
  });
});

describe("fichiers déposés", () => {
  const zip = (f: Record<string, string | Buffer>) => archiver(Object.entries(f).map(([nom, c]) => ({ nom, octets: Buffer.from(c) })));
  const mot = (corps: string) => zip({ "[Content_Types].xml": "<Types/>", "word/document.xml": `<w:document><w:body>${corps}</w:body></w:document>` });
  const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
  test("Word : le texte, sans ce qui est masqué ou supprimé", async () => {
    const r = await lireCours(mot(`${p("L&apos;eau gèle.")}<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>Consigne cachée.</w:t></w:r><w:r><w:t>La glace fond.</w:t></w:r><w:del><w:r><w:delText>Ancien</w:delText></w:r></w:del></w:p>`));
    expect(r).toEqual({ ok: true, genre: "docx", texte: "L'eau gèle.\nLa glace fond.", coupe: false });
  });
  test("PowerPoint : dans l'ordre de la présentation", async () => {
    const r = await lireCours(zip({ "ppt/presentation.xml": '<p:sldIdLst><p:sldId id="1" r:id="rId2"/><p:sldId id="2" r:id="rId1"/></p:sldIdLst>', "ppt/_rels/presentation.xml.rels": '<R><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></R>', "ppt/slides/slide1.xml": "<a:p><a:r><a:t>Deuxième</a:t></a:r></a:p>", "ppt/slides/slide2.xml": "<a:p><a:r><a:t>Première</a:t></a:r></a:p>" }));
    expect(r).toMatchObject({ ok: true, texte: "Première\n\nDeuxième" });
  });
  test("PDF : un vrai fichier, son texte", async () => {
    const flux = "BT /F1 12 Tf 20 100 Td (La glace fond au soleil.) Tj ET";
    const objets = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${flux.length}>>stream\n${flux}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
    let s = "%PDF-1.4\n";
    const places = objets.map((o, i) => { const d = s.length; s += `${i + 1} 0 obj${o}endobj\n`; return d; });
    const x = s.length;
    s += `xref\n0 6\n0000000000 65535 f \n${places.map((d) => `${String(d).padStart(10, "0")} 00000 n \n`).join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    expect(await lireCours(Buffer.from(s, "latin1"))).toMatchObject({ ok: true, genre: "pdf", texte: "La glace fond au soleil." });
  });
  test("refusés : faux type, macros, entités XML, bombe, archive trop pleine, photo, ancien Word", async () => {
    const raison = async (b: Buffer) => { const r = await lireCours(b); return r.ok ? "lu" : r.raison; };
    expect(await raison(Buffer.from("MZ programme"))).toBe("format");
    expect(await raison(Buffer.from("un simple texte.pdf"))).toBe("format");
    expect(await raison(zip({ "word/document.xml": p("Bonjour"), "word/vbaProject.bin": "x" }))).toBe("macros");
    expect(await raison(zip({ "word/document.xml": `<!DOCTYPE x [<!ENTITY a "b">]>${p("&a;")}` }))).toBe("format");
    expect(await raison(zip({ "word/document.xml": Buffer.alloc(45_000_000, 0x20) }))).toBe("trop_gros");
    expect(await raison(zip(Object.fromEntries(Array.from({ length: 1501 }, (_, i) => [`f${i}`, "x"]))))).toBe("trop_gros");
    expect(await raison(zip({ "notes.txt": "x" }))).toBe("format");
    expect(await raison(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("photo");
    expect(await raison(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))).toBe("ancien");
    expect(await raison(Buffer.from("%PDF-1.4 abîmé"))).toBe("illisible");
    expect(await raison(Buffer.alloc(20 * 1024 * 1024 + 1))).toBe("trop_gros");
    expect(await raison(mot(p(" ")))).toBe("vide");
  });
});

describe("la leçon écrite avant l'inscription", () => {
  const lecon = "L'eau gèle. La glace fond. La vapeur monte. La pluie tombe.";
  test("un texte corrigé reste cette leçon, un autre texte ne l'efface pas", () => {
    expect(vientDe(lecon, lecon)).toBe(true);
    expect(vientDe("L'eau gèle.\nLa glace fond.\nLa vapeur monte.\nIl neige.", lecon)).toBe(true);
    expect(vientDe("La forêt est grande. L'eau gèle.", lecon)).toBe(false);
    expect(vientDe("", "")).toBe(false);
  });
});
