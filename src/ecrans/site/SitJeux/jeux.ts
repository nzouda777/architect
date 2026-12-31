export type Filtre = "tous" | "francais" | "mathematique" | "sciences" | "histoire" | "equipe";
export const FILTRES = ["tous", "francais", "mathematique", "sciences", "histoire", "equipe"] as const satisfies readonly Filtre[];

/** Les treize jeux, dans l'ordre du catalogue. `essai` : le modèle qui se joue sans compte sous `/jeux/<cle>`. */
export const CATALOGUE = [
  { cle: "mots", fond: "vert", filtres: ["francais", "sciences"], essai: "mots" },
  { cle: "phare", fond: "bleu", filtres: ["francais", "mathematique", "sciences", "histoire", "equipe"], essai: "quiz" },
  { cle: "calcul", fond: "ocre", filtres: ["mathematique"], essai: "calcul" },
  { cle: "paires", fond: "vert", filtres: ["francais", "sciences"], essai: "paires" },
  { cle: "tri", fond: "lac", filtres: ["francais", "sciences"], essai: "tri" },
  { cle: "phrase", fond: "lac", filtres: ["francais"], essai: "phrase" },
  { cle: "lettres", fond: "miel", filtres: ["francais"], essai: "lettres" },
  { cle: "bingo", fond: "brique", filtres: ["mathematique"], essai: "bingo" },
  { cle: "cartes", fond: "menthe", filtres: ["histoire"], essai: "cartes" },
  { cle: "trous", fond: "mer", filtres: ["francais"], essai: "trous" },
  { cle: "frise", fond: "rose", filtres: ["histoire"], essai: "frise" },
  { cle: "carte", fond: "mer", filtres: ["histoire"], essai: "carte" },
  { cle: "enquete", fond: "nuit", filtres: ["equipe"], essai: "enquete" },
] as const;
export type JeuCatalogue = (typeof CATALOGUE)[number];
export type CleJeu = JeuCatalogue["cle"];

export const jeuxDuFiltre = (f: Filtre) => CATALOGUE.filter((j) => f === "tous" || (j.filtres as readonly Filtre[]).includes(f));
export const jeuDuCatalogue = (cle: string) => CATALOGUE.find((j) => j.cle === cle);
export const cheminEssai = (cle: CleJeu) => `/jeux/${cle}`;
export const cheminEssais = "/jeux";
