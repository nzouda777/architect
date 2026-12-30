export const COQUES = {
  enseignant: { espace: "enseignant", actif: "PrfDefis", classe: "exemple" },
  famille: { espace: "famille", actif: "FamBilan", enfant: { id: "exemple", prenom: "Naomi" } },
  ecole: { espace: "ecole", actif: "EcoClasses" },
  administration: { espace: "administration", actif: "AdmSupport" },
  eleve: null,
} as const;

export type NomCoque = keyof typeof COQUES;
export const estCoque = (nom: string): nom is NomCoque => Object.hasOwn(COQUES, nom);
