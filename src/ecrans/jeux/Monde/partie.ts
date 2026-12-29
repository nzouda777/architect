import { jeu, JEUX, type IdJeu, type Mots, type Paires, type Phrases, type Quiz, type Tri } from "./demonstration";

// Règles des jeux d'essai, reprises de reference/source/Monde.dc.html. Elles tournent dans le navigateur parce que rien
// n'est enregistré. Dans l'espace élève, le serveur corrige et compte les points.

/** Clé de src/messages, sous jeux.Monde.guide, et ses valeurs. */
export type Message = { cle: "consigne" | "exact" | "faux" | "question" | "pasIci" | "range" | "fin" | "cherche" | "reunie" | "pasEnsemble" | "resteMots" | "tremble" | "phraseSuivante" | "derniereLettre" | "dejaTrouve" | "pasDeMot" | "motTrouve" | "motBonus"; valeurs?: Record<string, string | number> };

export type Partie = {
  id: IdJeu;
  rang: number;
  score: number;
  message: Message;
  finie: boolean;
  /** Quiz : réponse choisie, puis nombre de bonnes réponses. */
  choix: number | null;
  justes: number;
  /** Une erreur a été faite sur la question en cours : elle rapporte 5 points au lieu de 10. */
  erreur: boolean;
  ouvertes: number[];
  gagnees: number[];
  poses: number[];
  depuis: number | null;
  trouves: string[];
};

export type Depart = "carte" | "fin" | Exclude<IdJeu, "eau">;

export const commencer = (id: IdJeu): Partie => ({
  id, rang: 0, score: 0, message: { cle: "consigne" }, finie: false, choix: null, justes: 0, erreur: false, ouvertes: [], gagnees: [], poses: [], depuis: null, trouves: [],
});

/** États de départ des maquettes : une partie déjà en cours. */
export function departDe(depart: Depart): Partie | null {
  switch (depart) {
    case "carte":
      return null;
    case "calcul":
      return { ...commencer("calcul"), rang: 3, justes: 3, score: 30, message: { cle: "question", valeurs: { rang: 4, total: 5 } } };
    case "tri":
      return { ...commencer("tri"), rang: 5, score: 50, message: { cle: "range" } };
    case "paires":
      return { ...commencer("paires"), gagnees: [0, 5, 7, 1], ouvertes: [2], score: 20, message: { cle: "cherche" } };
    case "phrase":
      return { ...commencer("phrase"), poses: [1, 4, 3] };
    case "phare":
      return { ...commencer("phare"), rang: 1, justes: 1, score: 10, message: { cle: "question", valeurs: { rang: 2, total: 5 } } };
    case "mots":
      return { ...commencer("mots"), trouves: ["FEUILLE", "SEL"], score: 15 };
    case "fin":
      return { ...commencer("calcul"), score: 40, finie: true, message: { cle: "fin" } };
  }
}

export const briquesGagnees = (score: number) => Math.round(score / 5);

export function pointsPossibles(id: IdJeu): number {
  const g = jeu(id);
  switch (g.genre) {
    case "quiz":
      return g.questions.length * 10;
    case "tri":
      return g.produits.length * 10;
    case "paires":
      return (g.cartes.length / 2) * 10;
    case "phrase":
      return g.phrases.length * 10;
    case "mots":
      return Object.keys(g.theme).length * 10 + Object.keys(g.bonus).length * 5;
  }
}

const finir = (p: Partie): Partie => ({ ...p, finie: true, message: { cle: "fin" } });

export function repondre(p: Partie, g: Quiz, choix: number): Partie {
  const q = g.questions[p.rang];
  if (!q || p.choix !== null) return p;
  const juste = choix === q.juste;
  return {
    ...p,
    choix,
    justes: p.justes + (juste ? 1 : 0),
    score: p.score + (juste ? 10 : 0),
    message: juste ? { cle: "exact" } : { cle: "faux", valeurs: { explication: q.explication } },
  };
}

export function continuer(p: Partie, g: Quiz): Partie {
  const total = g.questions.length;
  if (p.rang + 1 >= total) return finir(p);
  return { ...p, rang: p.rang + 1, choix: null, message: { cle: "question", valeurs: { rang: p.rang + 2, total } } };
}

export function ranger(p: Partie, g: Tri, etal: number): Partie {
  const produit = g.produits[p.rang];
  if (!produit) return p;
  if (etal !== produit.etal) return { ...p, erreur: true, message: { cle: "pasIci", valeurs: { produit: produit.nom } } };
  const suite = { ...p, score: p.score + (p.erreur ? 5 : 10), rang: p.rang + 1, erreur: false, message: { cle: "range" } as const };
  return suite.rang >= g.produits.length ? finir(suite) : suite;
}

export function retourner(p: Partie, g: Paires, n: number): Partie {
  const dejaOuvertes = p.ouvertes.length === 2 ? [] : p.ouvertes;
  if (p.gagnees.includes(n) || dejaOuvertes.includes(n)) return p;
  const [premiere] = dejaOuvertes;
  if (premiere === undefined) return { ...p, ouvertes: [n], message: { cle: "cherche" } };
  const a = g.cartes[premiere] ?? "";
  const b = g.cartes[n] ?? "";
  if (g.familles[a] !== b && g.familles[b] !== a) return { ...p, ouvertes: [premiere, n], message: { cle: "pasEnsemble", valeurs: { a, b } } };
  const suite: Partie = { ...p, ouvertes: [], gagnees: [...p.gagnees, premiere, n], score: p.score + 10, message: { cle: "reunie", valeurs: { a, b } } };
  return suite.gagnees.length === g.cartes.length ? finir(suite) : suite;
}

export const poser = (p: Partie, n: number): Partie => ({ ...p, poses: [...p.poses, n] });
export const retirer = (p: Partie, n: number): Partie => ({ ...p, poses: p.poses.filter((x) => x !== n) });

export function traverser(p: Partie, g: Phrases): Partie {
  const phrase = g.phrases[p.rang];
  if (!phrase) return p;
  if (p.poses.map((n) => phrase.mots[n]).join(" ") !== phrase.reponse) {
    return { ...p, erreur: true, message: { cle: p.poses.length < phrase.mots.length ? "resteMots" : "tremble" } };
  }
  const suite: Partie = { ...p, score: p.score + (p.erreur ? 5 : 10), rang: p.rang + 1, poses: [], erreur: false, message: { cle: "phraseSuivante" } };
  return suite.rang >= g.phrases.length ? finir(suite) : suite;
}

export function toucherLettre(p: Partie, g: Mots, n: number): Partie {
  if (p.depuis === null) return { ...p, depuis: n, message: { cle: "derniereLettre" } };
  const { depuis } = p;
  const tous = Object.entries({ ...g.theme, ...g.bonus });
  const mot = tous.find(([, [a, b]]) => (a === depuis && b === n) || (a === n && b === depuis))?.[0];
  if (!mot) return { ...p, depuis: null, message: { cle: "pasDeMot" } };
  if (p.trouves.includes(mot)) return { ...p, depuis: null, message: { cle: "dejaTrouve", valeurs: { mot } } };
  const duTheme = mot in g.theme;
  const suite: Partie = {
    ...p,
    depuis: null,
    trouves: [...p.trouves, mot],
    score: p.score + (duTheme ? 10 : 5),
    message: { cle: duTheme ? "motTrouve" : "motBonus", valeurs: { mot } },
  };
  return suite.trouves.length === tous.length ? finir(suite) : suite;
}

/** Cases des mots trouvés. Un mot du thème l'emporte sur un mot bonus. */
export function casesTrouvees(g: Mots, trouves: string[]): Map<number, "theme" | "bonus"> {
  const cases = new Map<number, "theme" | "bonus">();
  for (const mot of trouves) {
    const place = g.theme[mot] ?? g.bonus[mot];
    if (!place) continue;
    const pas = (place[1] - place[0]) / (mot.length - 1);
    for (let i = 0; i < mot.length; i++) {
      const n = place[0] + pas * i;
      if (cases.get(n) !== "theme") cases.set(n, mot in g.theme ? "theme" : "bonus");
    }
  }
  return cases;
}

export const ILES_JOUABLES = ["mots", "calcul", "paires", "tri", "phrase", "phare", "eau"] as const satisfies readonly (keyof typeof JEUX)[];
