import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const fixtures = () => import("@/fixtures/pay");
const cadre = (ecran: ReactNode) => <Textes lots={["pay", "cpt"]}>{ecran}</Textes>;
const suites = async () => Promise.all([import("@/ecrans/pay/Suite/Suites"), fixtures()] as const);
const paiement = (offre: "famille" | "pro", exemple: "form" | "erreur" | "refus") => async () => {
  const [{ AboPaiement }, f] = await Promise.all([import("@/ecrans/pay/AboPaiement/AboPaiement"), fixtures()]);
  return cadre(<AboPaiement {...f.PAIEMENT} offre={offre} exemple={exemple} />);
};
const merci = (offre: "famille" | "pro") => async () => {
  const [{ PayOk }, f] = await Promise.all([import("@/ecrans/pay/PayOk/PayOk"), fixtures()]);
  return cadre(<PayOk offre={offre} paiement={f.PAYE[offre]} enfants={f.ENFANTS} courriel />);
};

export const pay: Registre = {
  AboOffre: async () => {
    const [{ AboOffre }, f] = await Promise.all([import("@/ecrans/pay/AboOffre/AboOffre"), fixtures()]);
    return cadre(<AboOffre prix={f.PRIX_VUS} />);
  },
  AboPaiement: paiement("famille", "form"),
  ProPaiement: paiement("pro", "form"),
  PayErreur: paiement("famille", "erreur"),
  PayRefus: paiement("famille", "refus"),
  PayAttente: async () => {
    const { EnCours } = await import("@/ecrans/pay/Caisse/Etapes");
    return cadre(<EnCours />);
  },
  Pay3DS: async () => {
    const { Verification } = await import("@/ecrans/pay/Caisse/Etapes");
    return cadre(<Verification total={"8,04\u00a0$"} fin4="4242" />);
  },
  PayOk: merci("famille"),
  ProOk: merci("pro"),
  AboRecu: async () => {
    const [{ AboRecu }, f] = await Promise.all([import("@/ecrans/pay/AboRecu/AboRecu"), fixtures()]);
    return cadre(<AboRecu recu={f.RECU} />);
  },
  AboGestion: async () => {
    const [{ AboGestion }, f] = await Promise.all([import("@/ecrans/pay/AboGestion/AboGestion"), fixtures()]);
    return cadre(<AboGestion cadre={f.FAMILLE} enfants={f.ENFANTS} vue={f.GESTION} />);
  },
  AboCarte: async () => {
    const [{ AboCarte }, f] = await Promise.all([import("@/ecrans/pay/AboCarte/AboCarte"), fixtures()]);
    return cadre(<AboCarte cadre={f.FAMILLE} des="29 janvier" encaisse={null} />);
  },
  PrfCarte: async () => {
    const [{ AboCarte }, f] = await Promise.all([import("@/ecrans/pay/AboCarte/AboCarte"), fixtures()]);
    return cadre(<AboCarte cadre={f.PROF} des="29 janvier" encaisse={null} />);
  },
  AboChanger: async () => {
    const [{ AboChanger }, f] = await Promise.all([import("@/ecrans/pay/AboChanger/AboChanger"), fixtures()]);
    return cadre(<AboChanger cadre={f.FAMILLE} prix={f.PRIX_VUS} apercu={f.APERCU} rappel exemple />);
  },
  AboChange: async () => {
    const [{ AboChange }, f] = await suites();
    return cadre(<AboChange cadre={f.FAMILLE} total={f.APERCU.total} prochain={f.APERCU.prochain} numero="exemple" courriel />);
  },
  AboAnnuler: async () => {
    const [{ AboAnnuler }, f] = await Promise.all([import("@/ecrans/pay/AboAnnuler/AboAnnuler"), fixtures()]);
    return cadre(<AboAnnuler cadre={f.FAMILLE} jusquAu={f.FIN} enfants={f.ENFANTS} exemple />);
  },
  PrfArret: async () => {
    const [{ PrfArret }, f] = await Promise.all([import("@/ecrans/pay/AboAnnuler/AboAnnuler"), fixtures()]);
    return cadre(<PrfArret cadre={f.PROF} jusquAu={f.FIN} quota={{ gratuits: 5, pro: 60 }} exemple />);
  },
  AboArrete: async () => {
    const [{ AboArrete }, f] = await suites();
    return cadre(<AboArrete cadre={f.FAMILLE} jusquAu={f.FIN} enfants={f.ENFANTS} courriel exemple />);
  },
  PrfArrete: async () => {
    const [{ PrfArrete }, f] = await suites();
    return cadre(<PrfArrete cadre={f.PROF} jusquAu={f.FIN} courriel />);
  },
  AboEchec: async () => {
    const [{ AboEchec }, f] = await Promise.all([import("@/ecrans/pay/AboEchec/AboEchec"), fixtures()]);
    return cadre(<AboEchec cadre={f.FAMILLE} retard={f.RETARD} enfants={f.ENFANTS} encaisse={null} />);
  },
  AboRegle: async () => {
    const [{ AboRegle }, f] = await suites();
    return cadre(<AboRegle cadre={f.FAMILLE} total={"8,04\u00a0$"} prochain="28 février 2027" numero="exemple" />);
  },
  AboRembourse: async () => {
    const [{ AboRembourse }, f] = await Promise.all([import("@/ecrans/pay/AboRembourse/AboRembourse"), fixtures()]);
    return cadre(<AboRembourse cadre={f.FAMILLE} paiements={[{ id: "exemple", date: "29 déc. 2026", montant: "8,04\u00a0$" }]} />);
  },
  AboRembOk: async () => {
    const [{ AboRembOk }, f] = await suites();
    return cadre(<AboRembOk cadre={f.FAMILLE} montant={"8,04\u00a0$"} date="29 décembre" etat="demande" courriel />);
  },
  PrfAbonnement: async () => {
    const [{ PrfAbonnement }, f] = await Promise.all([import("@/ecrans/pay/PrfAbonnement/PrfAbonnement"), fixtures()]);
    return cadre(<PrfAbonnement cadre={f.PROF} vue={f.PRO} usage={f.USAGE} exemple />);
  },
};
