import "server-only";
import type { Encaisse } from "@/ecrans/pay/Caisse/Caisse";
import type { RetardVu } from "@/ecrans/pay/AboEchec/AboEchec";
import type { ApercuVu } from "@/ecrans/pay/AboChanger/AboChanger";
import type { CadreFamille, CadreProf } from "@/ecrans/pay/Coque";
import { periodeSuivante, type Offre } from "@/ecrans/pay/prix";
import { detaillerTaxes, ecrireCents, ecrireTaxe, PROVINCES_CODES } from "@/ecrans/site/licence";
import { ecrireJour } from "@/i18n/dates-prof";
import { dateLongue } from "@/i18n/echeance";
import type { QuiAdulte } from "@/server/acces/cadre";
import type { Adulte } from "@/server/acces/identite";
import type { Tx } from "@/server/db";
import { cadreFamille } from "@/server/fam/lectures";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { apercuAnnuel, paiementOuvert } from "./abonnement";
import { droits } from "./droits";
import { clientLu, enfantsDe, lireRetard } from "./lectures";
import { passerelle } from "./passerelle";

// Assemble ce que chaque page d'abonnement donne à son écran. Les droits se lisent à l'heure vraie, jamais à celle de la démonstration.

export const cadrePour = async (tx: Tx, qui: QuiAdulte): Promise<CadreFamille | CadreProf> => {
  if (qui.espace === "enseignant") return { espace: "enseignant", ...prof(qui, await mesClasses(tx, qui)) };
  const { utilisateur, enfant } = await cadreFamille(tx, qui);
  return { espace: "famille", utilisateur, enfant };
};
/** Pour une page ouverte aux deux espaces : la famille d'abord. */
export const dansSonEspace = (qui: Adulte): QuiAdulte => ({ ...qui, espace: qui.espaces.includes("famille") ? "famille" : "enseignant" });
export const offreDe = (qui: QuiAdulte): Offre => (qui.espace === "enseignant" ? "pro" : "famille");

/** La clé publique de Stripe, ou le double local. `ferme` : sans clé en ligne, ou arrêté par l'équipe. */
export async function encaisser(): Promise<NonNullable<Encaisse>> {
  const p = await passerelle();
  if (!p) return { genre: "ferme", bientot: true };
  if (!(await paiementOuvert())) return { genre: "ferme" };
  if (p.genre === "essai") return { genre: "essai" };
  return p.clePublique ? { genre: "stripe", cle: p.clePublique } : { genre: "ferme" };
}

/** Ce qui est déjà offert : payer n'ajoute rien avant cette date. */
async function offertsVus(tx: Tx, qui: QuiAdulte, ici: Date): Promise<Record<Offre, string | null>> {
  const { offerts: o } = await droits(tx, qui, ici);
  return { famille: o.famille && dateLongue(o.famille.fin), pro: o.pro && dateLongue(o.pro.fin) };
}

export async function donneesPaiement(tx: Tx, qui: QuiAdulte) {
  const c = await clientLu(tx, qui);
  const [offre, ici] = [offreDe(qui), new Date()];
  return {
    offre,
    offerts: await offertsVus(tx, qui, ici),
    offres: (["famille", "pro"] as const).filter((o) => qui.espaces.includes(o === "pro" ? "enseignant" : "famille")),
    provinces: PROVINCES_CODES,
    depart: { courriel: c?.billingEmail || qui.courriel, province: c?.province ?? ("QC" as const), codePostal: c?.postalCode ?? "" },
    prochain: { mois: ecrireJour(periodeSuivante(ici, "mois")), an: ecrireJour(periodeSuivante(ici, "an")) },
  };
}

export async function donneesRetard(tx: Tx, qui: QuiAdulte): Promise<{ retard: RetardVu; enfants: { prenom: string; nombre: number } } | null> {
  const r = await lireRetard(tx, qui, offreDe(qui), new Date());
  if (!r) return null;
  return { retard: r, enfants: qui.espace === "famille" ? await enfantsDe(tx, qui) : { prenom: "", nombre: 0 } };
}
export async function apercuVu(qui: QuiAdulte): Promise<ApercuVu | "deja" | "arret" | "absent"> {
  const offre = offreDe(qui);
  const a = await apercuAnnuel(qui.userId, offre);
  if (a.etat !== "pret") return a.etat;
  const calcul = detaillerTaxes(a.sousTotal - a.credit, a.province);
  const memes = calcul.reduce((n, x) => n + x.cents, 0) === a.taxes;
  return {
    sousTotal: ecrireCents(a.sousTotal),
    credit: `−${ecrireCents(a.credit)}`,
    taxes: memes ? calcul.map((x) => ({ nom: ecrireTaxe(x), montant: ecrireCents(x.cents) })) : [{ nom: null, montant: ecrireCents(a.taxes) }],
    total: ecrireCents(a.total),
    cents: a.total,
    fin4: a.fin4,
    prochain: ecrireJour(periodeSuivante(new Date(), "an")),
  };
}
