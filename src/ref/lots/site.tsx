import type { ReactNode } from "react";
import { TextesSite, type EcranSite } from "@/ecrans/site/TextesSite";
import { route } from "@/routes";
import type { Registre } from "../types";

type Options = { jeux?: boolean; formulaire?: boolean };
const cadre = (ecran: ReactNode, ecrans: readonly EcranSite[] = [], options: Options = {}) => (
  <TextesSite ecrans={ecrans} {...options}>
    {ecran}
  </TextesSite>
);

export const site: Registre = {
  Accueil: async () => {
    const { Accueil } = await import("@/ecrans/site/Accueil/Accueil");
    return cadre(<Accueil />, ["Accueil"], { jeux: true });
  },
  Tarifs: async () => {
    const { Tarifs } = await import("@/ecrans/site/Tarifs/Tarifs");
    return cadre(<Tarifs />, ["Tarifs"]);
  },
  Inscription: async () => {
    const [{ Inscription }, { INSCRIPTION }] = await Promise.all([import("@/ecrans/site/Inscription/Inscription"), import("@/fixtures/site")]);
    return cadre(<Inscription {...INSCRIPTION} />, ["Inscription"], { jeux: true, formulaire: true });
  },
  APropos: async () => {
    const { APropos } = await import("@/ecrans/site/APropos/APropos");
    return cadre(<APropos />, [], { jeux: true });
  },
  Contact: async () => {
    const { Contact } = await import("@/ecrans/site/Contact/Contact");
    return cadre(<Contact />, ["Contact"], { formulaire: true });
  },
  Legal: async () => {
    const { Legal } = await import("@/ecrans/site/Legal/Legal");
    return cadre(<Legal document="confidentialite" />);
  },
  SitJeux: async () => {
    const { SitJeux } = await import("@/ecrans/site/SitJeux/SitJeux");
    return cadre(<SitJeux />, ["SitJeux"]);
  },
  SitAide: async () => {
    const [{ SitAide }, { QUESTION_AIDE }] = await Promise.all([import("@/ecrans/site/SitAide/SitAide"), import("@/fixtures/site")]);
    return cadre(<SitAide question={QUESTION_AIDE} />, ["SitAide"]);
  },
  SitArticle: async () => {
    const { SitArticle } = await import("@/ecrans/site/SitArticle/SitArticle");
    return cadre(<SitArticle article="accord-des-parents" />, ["SitArticle"]);
  },
  SitStatut: async () => {
    const [{ SitStatut }, { STATUT }] = await Promise.all([import("@/ecrans/site/SitStatut/SitStatut"), import("@/fixtures/site")]);
    return cadre(<SitStatut statut={STATUT} exemple />);
  },
  EcoDevis: async () => {
    const [{ EcoDevis }, { DEVIS, PROVINCES_DEVIS }] = await Promise.all([import("@/ecrans/site/EcoDevis/EcoDevis"), import("@/fixtures/site")]);
    return cadre(<EcoDevis depart={DEVIS} provinces={PROVINCES_DEVIS} pdf />, ["EcoDevis"], { formulaire: true });
  },
  EcoDevisOk: async () => {
    const [{ EcoDevisOk }, { DEVIS_ENVOYE }] = await Promise.all([import("@/ecrans/site/EcoDevisOk/EcoDevisOk"), import("@/fixtures/site")]);
    return cadre(<EcoDevisOk {...DEVIS_ENVOYE} facture={route("EcoFacture", { numero: "exemple" })} />);
  },
  Fonctionnalites: async () => {
    const { Fonctionnalites } = await import("@/ecrans/site/Fonctionnalites/Fonctionnalites");
    return cadre(<Fonctionnalites />, [], { jeux: true });
  },
  SitEnseignants: async () => {
    const { SitEnseignants } = await import("@/ecrans/site/SitEnseignants/SitEnseignants");
    return cadre(<SitEnseignants />);
  },
  SitFamilles: async () => {
    const { SitFamilles } = await import("@/ecrans/site/SitFamilles/SitFamilles");
    return cadre(<SitFamilles />);
  },
  SitEcoles: async () => {
    const { SitEcoles } = await import("@/ecrans/site/SitEcoles/SitEcoles");
    return cadre(<SitEcoles />);
  },
};
