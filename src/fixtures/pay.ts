import type { RetardVu } from "@/ecrans/pay/AboEchec/AboEchec";
import type { ApercuVu } from "@/ecrans/pay/AboChanger/AboChanger";
import type { VueAbonnement } from "@/ecrans/pay/AboGestion/AboGestion";
import type { PropsPaiement } from "@/ecrans/pay/AboPaiement/AboPaiement";
import type { DonneesRecu } from "@/ecrans/pay/AboRecu/AboRecu";
import type { CadreFamille, CadreProf } from "@/ecrans/pay/Coque";
import type { DernierPaiement } from "@/ecrans/pay/PayOk/PayOk";

// Les données inventées des maquettes de paiement. Pour `/ref` seulement.

export const FAMILLE: CadreFamille = { espace: "famille", utilisateur: { nom: "Nadia Keïta", initiales: "NK" }, enfant: { id: "exemple", prenom: "Naomi" } };
export const PROF: CadreProf = { espace: "enseignant", utilisateur: { nom: "Mélanie Gagnon", initiales: "MG" }, classe: "exemple" };
export const ENFANTS = { prenom: "Naomi", nombre: 1 };
const PROCHAIN = "29 janvier 2027";
export const FIN = "28 janvier 2027";
const carte = { fin: "4242", expiration: "12 / 29" };

export const GESTION: VueAbonnement = {
  abonnement: { offre: "famille", rythme: "mois", montant: "8,04\u00a0$", prochainPaiement: PROCHAIN, etat: { genre: "actif" } },
  carte,
  recus: [{ numero: "exemple", date: "29 déc. 2026", montant: "8,04\u00a0$", etat: "payee" }],
};
export const PRO: VueAbonnement = {
  abonnement: { offre: "pro", rythme: "mois", montant: "10,34\u00a0$", prochainPaiement: PROCHAIN, etat: { genre: "actif" } },
  carte,
  recus: [{ numero: "exemple", date: "29 déc. 2026", montant: "10,34\u00a0$", etat: "payee" }],
};
export const USAGE = { faits: 23, max: 60, deMois: "de décembre", repart: "29 janvier" };

export const PAIEMENT: Omit<PropsPaiement, "offre"> = {
  offres: ["famille", "pro"],
  provinces: ["QC", "ON", "NB", "AB"],
  depart: { courriel: "nadia@exemple.ca", province: "QC", codePostal: "H2X 1Y4" },
  prochain: { mois: PROCHAIN, an: "29 décembre 2027" },
  encaisse: null,
  exemple: "form",
};
export const PAYE: Record<"famille" | "pro", DernierPaiement> = {
  famille: { numero: "exemple", courriel: "nadia@exemple.ca", prochain: PROCHAIN, total: "8,04\u00a0$", sousTotal: "6,99\u00a0$", credit: null, taxes: [{ nom: "TPS (5\u00a0%)", montant: "0,35\u00a0$" }, { nom: "TVQ (9,975\u00a0%)", montant: "0,70\u00a0$" }] },
  pro: { numero: "exemple", courriel: "nadia@exemple.ca", prochain: PROCHAIN, total: "10,34\u00a0$", sousTotal: "8,99\u00a0$", credit: null, taxes: [{ nom: "TPS (5\u00a0%)", montant: "0,45\u00a0$" }, { nom: "TVQ (9,975\u00a0%)", montant: "0,90\u00a0$" }] },
};
export const RECU: DonneesRecu = {
  numero: "ARC-2026-01482, exemple",
  offre: "famille",
  rembourse: false,
  client: { nom: "Nadia Keïta", courriel: "nadia@exemple.ca", lieu: "Québec, H2X 1Y4" },
  vendeur: { nom: "[RAISON SOCIALE D'ARCHITECT]", adresse: "[ADRESSE]", taxes: "TPS [NUMÉRO], TVQ [NUMÉRO]" },
  ligne: "Abonnement Famille, du 29 décembre 2026 au 28 janvier 2027",
  sousTotal: "6,99\u00a0$",
  credit: null,
  taxes: PAYE.famille.taxes,
  total: "8,04\u00a0$",
  rendu: null,
  carte: "4242",
  date: "29 décembre 2026",
};
export const RETARD: RetardVu = { total: "8,04\u00a0$", carte: "4242", deMois: "de janvier", refuseLe: "29 janvier", jusquAu: "12 février 2027", jusquAuCourt: "12 février", essais: "le 1er, le 5 et le 12 février" };
export const APERCU: ApercuVu = { sousTotal: "69,90\u00a0$", credit: "−6,99\u00a0$", taxes: [{ nom: "TPS (5\u00a0%)", montant: "3,15\u00a0$" }, { nom: "TVQ (9,975\u00a0%)", montant: "6,28\u00a0$" }], total: "72,34\u00a0$", cents: 7234, fin4: "4242", prochain: "29 décembre 2027" };
export const PRIX_VUS = { mois: "6,99\u00a0$", an: "69,90\u00a0$", parMois: "5,83\u00a0$" };
