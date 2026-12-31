// Prix d'une licence d'école. Fonctions simples : l'estimation à l'écran et la soumission du serveur font le même calcul.
// Le montant facturé est toujours recalculé par le serveur. Taux à confirmer par un comptable (docs/paiement.md).

export const PRIX_ELEVE_CENTS = 500;
export const ELEVES_MAX = 100_000;
export const PROVINCES_NOMS = {
  QC: "Québec",
  ON: "Ontario",
  NB: "Nouveau-Brunswick",
  AB: "Alberta",
  BC: "Colombie-Britannique",
  MB: "Manitoba",
  NL: "Terre-Neuve-et-Labrador",
  NS: "Nouvelle-Écosse",
  NT: "Territoires du Nord-Ouest",
  NU: "Nunavut",
  PE: "Île-du-Prince-Édouard",
  SK: "Saskatchewan",
  YT: "Yukon",
} as const;
export type Province = keyof typeof PROVINCES_NOMS;
export const PROVINCES_CODES = Object.keys(PROVINCES_NOMS) as Province[];

/** Taux en cent-millièmes : 9 975 pour 9,975 %. Chaque taxe est arrondie à part. */
const TAUX: Record<Province, readonly number[]> = {
  QC: [5000, 9975],
  ON: [13_000],
  NB: [15_000],
  NL: [15_000],
  PE: [15_000],
  NS: [14_000],
  BC: [5000, 7000],
  MB: [5000, 7000],
  SK: [5000, 6000],
  AB: [5000],
  NT: [5000],
  NU: [5000],
  YT: [5000],
};
export type NomTaxes = "QC" | "TVH" | "TPS" | "TVP" | "MB";
export function nomTaxes(p: Province): NomTaxes {
  if (p === "QC" || p === "MB") return p;
  if (p === "BC" || p === "SK") return "TVP";
  return TAUX[p][0] === 5000 ? "TPS" : "TVH";
}

/** Taxes d'un montant en cents. */
export const calculerTaxes = (cents: number, province: Province): number => TAUX[province].reduce((somme, taux) => somme + Math.round((cents * taux) / 100_000), 0);

export function calculerLicence(eleves: number, province: Province) {
  const sousTotal = eleves * PRIX_ELEVE_CENTS;
  const taxes = calculerTaxes(sousTotal, province);
  return { sousTotal, taxes, total: sousTotal + taxes };
}

export interface Taxe {
  nom: "TPS" | "TVQ" | "TVH" | "TVP";
  /** En cent-millièmes. */
  taux: number;
  cents: number;
}
/** Une ligne par taxe, comme sur une facture. */
export function detaillerTaxes(sousTotal: number, province: Province): Taxe[] {
  const taux = TAUX[province];
  const nom = (i: number): Taxe["nom"] => (i ? (province === "QC" ? "TVQ" : "TVP") : taux[0] === 5000 ? "TPS" : "TVH");
  return taux.map((x, i) => ({ nom: nom(i), taux: x, cents: Math.round((sousTotal * x) / 100_000) }));
}
const pourcent = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 3 });
/** « TVQ (9,975 %) ». */
export const ecrireTaxe = (x: Taxe) => `${x.nom} (${pourcent.format(x.taux / 1000)} %)`;

/** Ce qui baisse le prix. `mixte` : le service de paiement ne donne pas le partage entre rabais et temps rendu, et on ne devine pas. */
export type Credit = { genre: "rabais" | "temps" | "mixte"; montant: string };

const nombre = new Intl.NumberFormat("fr-CA");
const montant = new Intl.NumberFormat("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** « 1 500 ». */
export const ecrireNombre = (n: number) => nombre.format(n);
/** « 1 954,58 $ ». */
export const ecrireCents = (cents: number) => `${montant.format(cents / 100)} $`;
/** « 1 500 $ », sans les cents. */
export const ecrireDollars = (cents: number) => `${nombre.format(cents / 100)} $`;
