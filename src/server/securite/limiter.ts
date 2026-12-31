import "server-only";
import { sql } from "drizzle-orm";
import { baseAuth, compterEssai } from "@/server/db";
import { empreinte } from "./empreintes";

// La seule limite d'essais de l'application. Compteurs dans Postgres, jamais en mémoire : chaque instance aurait le sien.
// Pour passer à Redis : remplacer `compteur` ci-dessous, rien d'autre.

const MIN = 60;
const HEURE = 60 * MIN;
const JOUR = 24 * HEURE;

interface Regle<C extends string = string> {
  /** Ce qu'on compte : une ou plusieurs clés mises ensemble. */
  par: readonly C[];
  max: number;
  fenetre: number;
  /** Premier blocage. Il double à chaque blocage de suite. */
  blocage?: number;
  /** Attente la plus longue. */
  plafond?: number;
}
const regles = <C extends string>(...r: Regle<C>[]) => r;

/**
 * Le réseau d'abord : un réseau bloqué ne consomme pas les essais d'un courriel.
 * `appareil` et `courriel` de « Demander un lien » : un navigateur déjà connu du compte a son propre compteur.
 * Un inconnu qui épuise les demandes d'un courriel ne prive donc pas la personne de ses liens.
 */
export const LIMITES = {
  "lien.demande": regles(
    { par: ["reseau"], max: 20, fenetre: 15 * MIN, plafond: HEURE },
    { par: ["courriel", "connu"], max: 3, fenetre: 15 * MIN, plafond: HEURE },
    { par: ["courriel", "connu"], max: 10, fenetre: JOUR },
  ),
  "lien.ouverture": regles({ par: ["jeton", "reseau"], max: 5, fenetre: 15 * MIN, plafond: HEURE }),
  /** Un inconnu qui épuise les essais d'un courriel ne bloque pas les navigateurs déjà connus du compte. */
  "motdepasse.essai": regles({ par: ["reseau"], max: 40, fenetre: 15 * MIN, plafond: HEURE }, { par: ["courriel", "connu"], max: 5, fenetre: 15 * MIN, plafond: HEURE }),
  "code.courriel": regles({ par: ["jeton"], max: 5, fenetre: 15 * MIN, plafond: HEURE }),
  "classe.code": regles({ par: ["appareil"], max: 10, fenetre: 5 * MIN, plafond: HEURE }, { par: ["reseau"], max: 200, fenetre: 5 * MIN, plafond: 15 * MIN }),
  /** En plus des trois essais par élève : un appareil ne ferme pas les images de toute une classe. */
  "image.essai": regles({ par: ["appareil"], max: 40, fenetre: 5 * MIN, plafond: HEURE }),
  "double.verification": regles({ par: ["compte"], max: 5, fenetre: 15 * MIN, blocage: 15 * MIN, plafond: 4 * HEURE }),
  /** Un code à six chiffres ne sert qu'une fois. */
  "double.code": regles({ par: ["compte", "code"], max: 1, fenetre: 2 * MIN, blocage: 2 * MIN, plafond: 2 * MIN }),
  "compte.inscription": regles({ par: ["reseau", "appareil"], max: 5, fenetre: HEURE }, { par: ["reseau"], max: 60, fenetre: HEURE }),
  "accord.reponse": regles({ par: ["jeton", "reseau"], max: 20, fenetre: 15 * MIN, plafond: HEURE }),
  "accord.demande": regles({ par: ["compte"], max: 20, fenetre: HEURE }, { par: ["courriel"], max: 5, fenetre: JOUR }),
  "invitation.reponse": regles({ par: ["jeton", "reseau"], max: 20, fenetre: 15 * MIN, plafond: HEURE }),
  "formulaire.public": regles({ par: ["reseau", "courriel"], max: 5, fenetre: HEURE }, { par: ["reseau"], max: 30, fenetre: HEURE }),
  "paiement": regles({ par: ["compte"], max: 5, fenetre: 15 * MIN }),
  "ia.generation": regles({ par: ["compte"], max: 10, fenetre: HEURE }),
  "fichier": regles({ par: ["compte"], max: 30, fenetre: HEURE }),
  "partie.fin": regles({ par: ["eleve"], max: 60, fenetre: 10 * MIN, plafond: 10 * MIN }),
  "recherche": regles({ par: ["session"], max: 60, fenetre: MIN, plafond: 5 * MIN }),
  /** Écritures ordinaires d'une personne connectée. */
  "ecriture": regles({ par: ["session"], max: 120, fenetre: MIN, plafond: 5 * MIN }),
  "compte.sensible": regles({ par: ["compte"], max: 20, fenetre: HEURE, plafond: HEURE }),
} as const;
export type ActionLimitee = keyof typeof LIMITES;
export type Cles<A extends ActionLimitee> = Record<(typeof LIMITES)[A][number]["par"][number], string>;

export type Limite = { autorise: true } | { autorise: false; attendreSecondes: number; cause: "essais" | "reseau_bloque" };

const nomRegle = (action: string, i: number) => `${action}#${i}`;
const cleDe = (action: string, regle: Regle, cles: Record<string, string>) => empreinte("limite", action, ...regle.par.map((p) => `${p}=${cles[p] ?? ""}`));

/** Le réseau est-il bloqué, à la main ou après une rafale ? Jamais pour une école connue. */
export async function reseauBloque(reseau: string): Promise<number> {
  const r = await baseAuth().execute<{ s: number }>(sql`
    select ceil(extract(epoch from max(b.ends_at) - now()))::int as s from network_blocks b
    where b.network_hmac = ${reseau} and b.lifted_at is null and b.starts_at <= now() and b.ends_at > now()
      and not exists (select 1 from trusted_networks t where t.network_hmac = b.network_hmac) having count(*) > 0`);
  return r.rows[0]?.s ?? 0;
}

const compteur = compterEssai;

/** Compte un essai. Refusé : rendre `attendreSecondes` à la personne, par CptBloque ou `Retry-After`. */
export async function limiter<A extends ActionLimitee>(action: A, cles: Cles<A>): Promise<Limite> {
  const valeurs = cles as Record<string, string>;
  if (valeurs.reseau) {
    const s = await reseauBloque(valeurs.reseau);
    if (s > 0) return { autorise: false, attendreSecondes: s, cause: "reseau_bloque" };
  }
  const liste = LIMITES[action] as readonly Regle[];
  for (const [i, regle] of liste.entries()) {
    const e = await compteur(baseAuth(), {
      action: nomRegle(action, i),
      cle: cleDe(action, regle, valeurs),
      max: regle.max,
      fenetreSecondes: regle.fenetre,
      blocageSecondes: regle.blocage ?? regle.fenetre,
      plafondSecondes: regle.plafond ?? JOUR,
    });
    if (!e.autorise) return { autorise: false, attendreSecondes: Math.max(1, e.attendreSecondes), cause: "essais" };
  }
  return { autorise: true };
}

/** Les compteurs d'une action pour ces clés, afin de les remettre à zéro : après une réussite, ou par l'équipe. */
export const compteursDe = <A extends ActionLimitee>(action: A, cles: Cles<A>) =>
  (LIMITES[action] as readonly Regle[]).map((r, i) => ({ action: nomRegle(action, i), cle: cleDe(action, r, cles as Record<string, string>) }));

export async function oublierEssais<A extends ActionLimitee>(action: A, cles: Cles<A>): Promise<void> {
  for (const c of compteursDe(action, cles)) await baseAuth().execute(sql`select connexion.oublier_essais(${c.action}, ${c.cle})`);
}
