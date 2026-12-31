import "server-only";
import type { FicheVue, OptionsFiche } from "@/ecrans/prof-b/contrats";

/**
 * Le contrat entre l'écran d'export et la fabrication des fichiers.
 *
 * Une fabrique reçoit la fiche déjà lue et contrôlée, et rend les octets du fichier. Elle n'ouvre ni base, ni réseau.
 * - `options.corrige` : le corrigé sur une page à part. `options.gros` : gros caractères. `options.niveaux` : une version simple en plus.
 * - `fiche` ne contient aucun renseignement sur un élève, ni le nom de l'auteur.
 * - Une erreur lancée annule tout : ni export enregistré, ni quota consommé.
 */
export type Fabrique = (fiche: FicheVue, options: OptionsFiche) => Promise<{ contenu: Uint8Array<ArrayBuffer>; pages: number }>;

/** Le PDF n'a que les polices de tout lecteur : un emoji ou une autre écriture sortirait en « ? ». On le dit, au lieu de le cacher. */
export class SigneAbsent extends Error {
  override name = "SigneAbsent";
}
