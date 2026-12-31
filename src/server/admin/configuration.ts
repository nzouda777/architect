import "server-only";
import type { ReglageManquant } from "@/ecrans/admin/Admin/vues";
import type { Adulte } from "@/server/acces/identite";
import { lireReglagesIA } from "@/server/ia/reglages";
import { soucisDeReglages } from "@/server/securite/env";
import { texte } from "./commun";

/** Ce qui est fermé faute de réglage, une ligne par fonction. Le nom des variables, jamais leur valeur, et pour le rôle administration seulement. */
export function reglagesManquants(qui: Pick<Adulte, "roles">): ReglageManquant[] {
  if (!qui.roles.includes("administration")) return [];
  const ia = lireReglagesIA();
  const soucis: { nom: string; effet: ReglageManquant["effet"] }[] = [...soucisDeReglages(), ...(ia.etat === "ferme" ? ia.manque.map((nom) => ({ nom, effet: "ia" as const })) : [])];
  const effets = [...new Set(soucis.map((s) => s.effet))];
  return effets.map((effet) => ({ effet, texte: texte(`reglages.effets.${effet}`), noms: soucis.filter((s) => s.effet === effet).map((s) => s.nom) }));
}
