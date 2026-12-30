// Ce qu'une personne prépare avant d'avoir un compte : niveau, province et leçon. Tout reste dans son navigateur.
// Le serveur ne garde aucun texte d'une personne qu'il ne connaît pas encore. Voir docs/decisions.md.
import { z } from "zod";

const CLE = "architect.preparation";
const DUREE_MS = 24 * 3600_000;
export const LECON_MAX = 20_000;
export const ANNEES_INSCRIPTION = ["3", "4", "5", "6"] as const;
export const PROVINCES_INSCRIPTION = ["QC", "ON", "NB", "autre"] as const;

const forme = z.object({ niveau: z.enum(ANNEES_INSCRIPTION), province: z.enum(PROVINCES_INSCRIPTION), lecon: z.string().max(LECON_MAX), le: z.number() });
export type Preparation = Omit<z.infer<typeof forme>, "le">;

/** Un navigateur peut refuser le stockage : l'inscription marche quand même. */
const sansPanne = <T>(f: () => T): T | null => {
  try {
    return f();
  } catch {
    return null;
  }
};
export const garderPreparation = (p: Preparation): void => void sansPanne(() => localStorage.setItem(CLE, JSON.stringify({ ...p, lecon: p.lecon.slice(0, LECON_MAX), le: Date.now() })));
export const oublierPreparation = (): void => void sansPanne(() => localStorage.removeItem(CLE));

/** `null` : rien, ou plus vieux que 24 heures. À lire par le premier écran de l'enseignant, puis à oublier. */
export function lirePreparation(): Preparation | null {
  const lu = sansPanne(() => forme.safeParse(JSON.parse(localStorage.getItem(CLE) ?? "null")).data) ?? null;
  if (!lu) return null;
  if (Date.now() - lu.le > DUREE_MS) {
    oublierPreparation();
    return null;
  }
  return { niveau: lu.niveau, province: lu.province, lecon: lu.lecon };
}
