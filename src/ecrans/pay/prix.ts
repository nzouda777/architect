// Les offres et leurs prix, avant taxes, en cents. Fonctions simples : l'écran affiche, le serveur recalcule, et Stripe facture.
// Un prix de Stripe différent d'ici arrête le paiement (`src/server/paiement/abonnement.ts`).
import { detaillerTaxes, type Province, type Taxe } from "@/ecrans/site/licence";

export const OFFRES = ["famille", "pro"] as const;
export type Offre = (typeof OFFRES)[number];
export const RYTHMES = ["mois", "an"] as const;
export type Rythme = (typeof RYTHMES)[number];

export const PRIX: Record<Offre, Record<Rythme, number>> = { famille: { mois: 699, an: 6990 }, pro: { mois: 899, an: 8990 } };

export interface Devis {
  sousTotal: number;
  rabais: number;
  taxes: Taxe[];
  total: number;
}
/** Le montant d'aujourd'hui. Les taxes se calculent après le rabais. */
export function calculerDevis(offre: Offre, rythme: Rythme, province: Province, rabais = 0): Devis {
  const sousTotal = PRIX[offre][rythme];
  const retire = Math.min(sousTotal, rabais);
  const taxes = detaillerTaxes(sousTotal - retire, province);
  return { sousTotal, rabais: retire, taxes, total: sousTotal - retire + taxes.reduce((n, x) => n + x.cents, 0) };
}

/** Le même jour, un mois ou un an plus tard. Un mois plus court finit à son dernier jour, comme chez Stripe. */
export function periodeSuivante(debut: Date, rythme: Rythme): Date {
  const mois = debut.getUTCMonth() + (rythme === "mois" ? 1 : 12);
  const dernier = new Date(Date.UTC(debut.getUTCFullYear(), mois + 1, 0)).getUTCDate();
  const d = new Date(debut);
  d.setUTCDate(1);
  d.setUTCMonth(mois);
  d.setUTCDate(Math.min(debut.getUTCDate(), dernier));
  return d;
}
