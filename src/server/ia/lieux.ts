import "server-only";
import { contientMot } from "./mots";

/** Le jeu « Carte à explorer » connaît les dix provinces et les trois territoires, et rien d'autre. */
export const PROVINCES = {
  BC: ["Colombie-Britannique"],
  AB: ["Alberta"],
  SK: ["Saskatchewan"],
  MB: ["Manitoba"],
  ON: ["Ontario"],
  QC: ["Québec"],
  NB: ["Nouveau-Brunswick"],
  NS: ["Nouvelle-Écosse"],
  PE: ["Île-du-Prince-Édouard", "Prince-Édouard"],
  NL: ["Terre-Neuve-et-Labrador", "Terre-Neuve"],
  YT: ["Yukon"],
  NT: ["Territoires du Nord-Ouest"],
  NU: ["Nunavut"],
} as const satisfies Record<string, readonly string[]>;
export type CodeProvince = keyof typeof PROVINCES;
const CODES = Object.keys(PROVINCES) as CodeProvince[];
export const nomProvince = (c: CodeProvince): string => PROVINCES[c]?.[0];
export const codeDe = (nom: string): CodeProvince | null => CODES.find((c) => PROVINCES[c].some((n) => n.localeCompare(nom.trim().replace(/^(?:le |la |l['’]|les )/iu, ""), "fr", { sensitivity: "base" }) === 0)) ?? null;
/** « Québec » peut être la ville : « à Québec », « ville de Québec », « fonde Québec ». */
const VILLE = /(?:\b(?:à|ville de|vers|fonde|fondation de|devant|de)\s)Québec\b(?!\s+est (?:une|la plus grande) (?:des )?provinces?)/iu;
export const provincesDans = (p: string): CodeProvince[] => CODES.filter((c) => PROVINCES[c].some((n) => contientMot(p, n)) && !(c === "QC" && VILLE.test(p) && !/\ble Québec\b/iu.test(p)));
