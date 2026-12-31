import { uuidV7 } from "@/server/db/uuid";
import type { Monde } from "../base/monde";
import { proprietaire } from "../base/monde";
import { abonner, brancher, etat } from "../base/paiement-aide";
import type { CasDuLot } from "./types";

const sien = "Lit et change seulement l'abonnement de la session";
const payes = new Map<string, Promise<{ id: string; numero: string }>>();
/** Un vrai parcours payé sur le double local, une fois par personne. */
function facture(userId: string): Promise<{ id: string; numero: string }> {
  const deja = payes.get(userId);
  if (deja) return deja;
  const neuve = (async () => {
    brancher();
    await abonner(userId);
    const p = await proprietaire();
    try {
      const f = (await etat(p, userId)).factures[0]!;
      return { id: f.id, numero: f.number };
    } finally {
      await p.fermer();
    }
  })();
  payes.set(userId, neuve);
  return neuve;
}
const page = { valide: () => ({}), sansObjet: sien };
const offre = "famille";
const rembourse = { part: "tout", vu: 804, raison: "change_avis", motif: "Vérification du cas" };
const numero = { valide: async (m: Monde) => ({ numero: (await facture(m.parentBen)).numero }), autre: async (m: Monde) => ({ numero: (await facture(m.parentAna)).numero }) };

export const cas: CasDuLot = {
  "pay.AboGestion": page,
  "pay.AboOffre": page,
  "pay.AboPaiement": page,
  "pay.PayOk": page,
  "pay.AboCarte": page,
  "pay.AboEchec": page,
  "pay.AboRegle": page,
  "pay.AboChanger": page,
  "pay.AboChange": page,
  "pay.AboAnnuler": page,
  "pay.AboArrete": page,
  "pay.AboRembourse": page,
  "pay.AboRembOk": page,
  "pay.PrfAbonnement": page,
  "pay.ProPaiement": page,
  "pay.ProOk": page,
  "pay.PrfCarte": page,
  "pay.PrfArret": page,
  "pay.PrfArrete": page,
  "pay.AboRecu": numero,
  "pay.recuPdf": numero,
  "pay.preparer": { valide: () => ({ offre, rythme: "mois", courriel: "recu@exemple.ca", province: "QC", codePostal: "H2X 1Y4" }), sansObjet: sien },
  "pay.suivre": { valide: () => ({ offre, session: "cs_essai_inconnue" }), sansObjet: "Une session d'autrui répond « inconnue » : voir tests/base/paiement-ecrans.test.ts" },
  "pay.ouvrirCarte": { valide: () => ({ offre, but: "carte" }), sansObjet: sien },
  "pay.confirmerEssai": { valide: () => ({ secret: "cs_essai_inconnue_secret_inconnu", carte: "accepte", approuve: "oui" }), sansObjet: "Double local seulement. Une session d'autrui répond « expirée »" },
  "pay.annuel": { valide: () => ({ offre, vu: 1 }), sansObjet: sien },
  "pay.arreterAbonnement": { valide: () => ({ offre, raison: "" }), sansObjet: sien },
  "pay.reprendreAbonnement": { valide: () => ({ offre }), sansObjet: sien },
  "pay.demanderRemboursement": { valide: async (m) => ({ facture: (await facture(m.parentBen)).id, raison: "change_avis" }), autre: async (m) => ({ facture: (await facture(m.parentAna)).id, raison: "change_avis" }) },
  "pay.rejoindreEcole": { valide: () => ({ code: "CODE-INCONNU" }), sansObjet: "Le code désigne l'école, et la base le vérifie" },
  "pay.preparerLicence": { valide: () => ({}), sansObjet: "Lit la facture ouverte de l'école de la session, jamais une facture nommée dans la demande" },
  "pay.suivreLicence": { valide: () => ({ session: "cs_essai_inconnue" }), sansObjet: "Une session d'une autre école répond « inconnue » : voir tests/base/paiement-ecole.test.ts" },
  "ecole.EcoCarte": { valide: () => ({}), sansObjet: "Lit la facture ouverte de l'école de la session" },
  "ecole.EcoPaye": { valide: () => ({}), sansObjet: "Une session d'une autre école ramène à la licence : voir tests/base/paiement-ecole.test.ts" },
  "admin.refuserRemboursement": { valide: async (m) => ({ paiement: (await facture(m.parentAna)).id, reponse: "Le délai est passé.", motif: "Essai" }), autre: () => ({ paiement: uuidV7(), reponse: "Le délai est passé.", motif: "Essai" }) },
  "admin.noterVirement": { valide: async (m) => ({ paiement: (await facture(m.parentAna)).id, reference: "Essai" }), autre: () => ({ paiement: uuidV7(), reference: "Essai" }) },
  "admin.rembourser": { valide: async (m) => ({ ...rembourse, paiement: (await facture(m.parentAna)).id }), autre: () => ({ ...rembourse, paiement: uuidV7() }) },
  "admin.AdmRembourse": { valide: async (m) => ({ id: (await facture(m.parentAna)).id }), autre: () => ({ id: uuidV7() }) },
};
