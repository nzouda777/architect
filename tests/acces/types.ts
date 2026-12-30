import type { Monde } from "../base/monde";

export type Personne = "anne" | "bruno" | "direction" | "autreDirection" | "parentAna" | "parentBen" | "admin" | "support" | "finance" | "relecture" | "ana" | "ben";
type Entree = Record<string, unknown>;

/**
 * Les cas d'attaque d'une action, d'une route ou d'une page. La clé est son `nom`.
 * Sans session et mauvais rôle sont joués tout seuls, à partir de `acces`.
 */
export type Cas = {
  /** Une demande permise. Elle doit passer : sinon les refus d'à côté ne prouvent rien. Pour une page ou une route : ses paramètres. */
  valide: (m: Monde) => Entree | Promise<Entree>;
  /** Qui la fait. Par défaut : anne (enseignant), parentAna (famille), direction (école), ana (élève), admin (équipe), parentBen (tout adulte). */
  qui?: Personne;
  /** Méthode d'une route. */
  methode?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
} & (
  | {
      /** La même demande avec l'objet d'une autre personne du même rôle. */
      autre: (m: Monde) => Entree | Promise<Entree>;
    }
  | {
      /** Aucun identifiant dans la demande : dire pourquoi elle ne peut pas toucher autrui. */
      sansObjet: string;
    }
);
export type CasDuLot = Record<string, Cas>;
