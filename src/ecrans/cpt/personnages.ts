import { PERSONNAGES, type Personnage } from "@/ui";

const LISTE: Personnage[] = Object.values(PERSONNAGES);
/** Un personnage stable pour un élève qui n'a pas encore choisi le sien. Tiré de l'identifiant, jamais du prénom. */
export function personnageDe(id: string): Personnage {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return LISTE[n % LISTE.length]!;
}
