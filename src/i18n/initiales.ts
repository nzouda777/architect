/** « Mélanie Gagnon » : MG. */
export const initiales = (nom: string): string => {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots.length > 1 ? (mots.at(-1)![0] ?? "") : "")).toUpperCase() || "?";
};
