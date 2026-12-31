import type { Province } from "@/ecrans/site/licence";

// L'adresse fixe la taxe. La première lettre d'un code postal dit sa province : les deux doivent aller ensemble.
const LETTRES: Record<Province, string> = { NL: "A", NS: "B", PE: "C", NB: "E", QC: "GHJ", ON: "KLMNP", MB: "R", SK: "S", AB: "T", BC: "V", NT: "X", NU: "X", YT: "Y" };

/** « h2x1y4 » devient « H2X 1Y4 ». `null` : pas un code postal du Canada. */
export function lireCodePostal(v: string): string | null {
  const s = v.toUpperCase().replace(/[\s-]/g, "");
  return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/.test(s) ? `${s.slice(0, 3)} ${s.slice(3)}` : null;
}
export const vaEnsemble = (codePostal: string, province: Province): boolean => LETTRES[province].includes(codePostal.charAt(0));
