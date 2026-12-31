import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["ecole", "cpt"]}>{ecran}</Textes>;

export const ecole: Registre = {
  EcoAccueil: async () => {
    const [{ EcoAccueil }, f] = await Promise.all([import("@/ecrans/ecole/EcoAccueil/EcoAccueil"), import("@/fixtures/ecole")]);
    return cadre(<EcoAccueil {...f.EcoAccueil} />);
  },
  EcoEnseignants: async () => {
    const [{ EcoEnseignants }, f] = await Promise.all([import("@/ecrans/ecole/EcoEnseignants/EcoEnseignants"), import("@/fixtures/ecole")]);
    return cadre(<EcoEnseignants {...f.EcoEnseignants} />);
  },
  EcoInviter: async () => {
    const [{ EcoInviter }, f] = await Promise.all([import("@/ecrans/ecole/EcoInviter/EcoInviter"), import("@/fixtures/ecole")]);
    return cadre(<EcoInviter {...f.EcoInviter} />);
  },
  EcoClasses: async () => {
    const [{ EcoClasses }, f] = await Promise.all([import("@/ecrans/ecole/EcoClasses/EcoClasses"), import("@/fixtures/ecole")]);
    return cadre(<EcoClasses {...f.EcoClasses} />);
  },
  EcoImport: async () => {
    const [{ EcoImport }, f] = await Promise.all([import("@/ecrans/ecole/EcoImport/EcoImport"), import("@/fixtures/ecole")]);
    return cadre(<EcoImport {...f.EcoImport} />);
  },
  EcoRapport: async () => {
    const [{ EcoRapport }, f] = await Promise.all([import("@/ecrans/ecole/EcoRapport/EcoRapport"), import("@/fixtures/ecole")]);
    return cadre(<EcoRapport {...f.EcoRapport} />);
  },
  EcoLicence: async () => {
    const [{ EcoLicence }, f] = await Promise.all([import("@/ecrans/ecole/EcoLicence/EcoLicence"), import("@/fixtures/ecole")]);
    return cadre(<EcoLicence {...f.EcoLicence} />);
  },
  EcoDonnees: async () => {
    const [{ EcoDonnees }, f] = await Promise.all([import("@/ecrans/ecole/EcoDonnees/EcoDonnees"), import("@/fixtures/ecole")]);
    return cadre(<EcoDonnees {...f.EcoDonnees} />);
  },
  EcoCompte: async () => {
    const [{ EcoCompte }, f] = await Promise.all([import("@/ecrans/ecole/EcoCompte/EcoCompte"), import("@/fixtures/ecole")]);
    return cadre(<EcoCompte {...f.EcoCompte} />);
  },
  EcoFacture: async () => {
    const [{ EcoFacture }, f] = await Promise.all([import("@/ecrans/ecole/EcoFacture/EcoFacture"), import("@/fixtures/ecole")]);
    return cadre(<EcoFacture {...f.EcoFacture} />);
  },
  EcoCarte: async () => {
    const [{ EcoCarte }, f] = await Promise.all([import("@/ecrans/ecole/EcoCarte/EcoCarte"), import("@/fixtures/ecole")]);
    return <Textes lots={["ecole", "cpt", "pay"]}><EcoCarte {...f.EcoCarte} /></Textes>;
  },
  EcoPaye: async () => {
    const [{ EcoPaye }, f] = await Promise.all([import("@/ecrans/ecole/EcoPaye/EcoPaye"), import("@/fixtures/ecole")]);
    return cadre(<EcoPaye {...f.EcoPaye} />);
  },
};
