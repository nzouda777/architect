import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["prof-b", "prof-a", "cpt", "fam"]}>{ecran}</Textes>;
const donnees = () => import("@/fixtures/prof-b");

export const profB: Registre = {
  PrfBiblio: async () => {
    const [{ PrfBiblio }, f] = await Promise.all([import("@/ecrans/prof-b/PrfBiblio/PrfBiblio"), donnees()]);
    return cadre(<PrfBiblio prof={f.prof} vue={f.PrfBiblio} />);
  },
  PrfPartage: async () => {
    const [{ PrfPartage }, f] = await Promise.all([import("@/ecrans/prof-b/PrfPartage/PrfPartage"), donnees()]);
    return cadre(<PrfPartage prof={f.prof} vue={f.PrfPartage} />);
  },
  PrfExport: async () => {
    const [{ PrfExport }, f] = await Promise.all([import("@/ecrans/prof-b/PrfExport/PrfExport"), donnees()]);
    return cadre(<PrfExport prof={f.prof} vue={f.PrfExport} />);
  },
  PrfExportOk: async () => {
    const [{ PrfExportOk }, f] = await Promise.all([import("@/ecrans/prof-b/PrfExportOk/PrfExportOk"), donnees()]);
    return cadre(<PrfExportOk prof={f.prof} vue={f.PrfExportOk} />);
  },
  PrfPlan: async () => {
    const [{ PrfPlan }, f] = await Promise.all([import("@/ecrans/prof-b/PrfPlan/PrfPlan"), donnees()]);
    return cadre(<PrfPlan prof={f.prof} vue={f.PrfPlan} />);
  },
  PrfMateriel: async () => {
    const [{ PrfMateriel }, f] = await Promise.all([import("@/ecrans/prof-b/PrfMateriel/PrfMateriel"), donnees()]);
    return cadre(<PrfMateriel prof={f.prof} vue={f.PrfMateriel} />);
  },
  PrfMessages: async () => {
    const [{ PrfMessages }, f] = await Promise.all([import("@/ecrans/prof-b/PrfMessages/PrfMessages"), donnees()]);
    return cadre(<PrfMessages prof={f.prof} vue={f.PrfMessages} />);
  },
  PrfRecherche: async () => {
    const [{ PrfRecherche }, f] = await Promise.all([import("@/ecrans/prof-b/PrfRecherche/PrfRecherche"), donnees()]);
    return cadre(<PrfRecherche prof={f.prof} depart={f.PrfRecherche} exemple />);
  },
  PrfCompte: async () => {
    const [{ PrfCompte }, f] = await Promise.all([import("@/ecrans/prof-b/PrfCompte/PrfCompte"), donnees()]);
    return cadre(<PrfCompte prof={f.prof} vue={f.PrfCompte} />);
  },
  PrfLimite: async () => {
    const [{ PrfLimite }, f] = await Promise.all([import("@/ecrans/prof-b/PrfLimite/PrfLimite"), donnees()]);
    return cadre(<PrfLimite prof={f.prof} vue={f.PrfLimite} />);
  },
  Studio: async () => {
    const [{ Studio }, f] = await Promise.all([import("@/ecrans/prof-b/Studio/Studio"), donnees()]);
    return cadre(<Studio prof={f.prof} vue={f.Studio} />);
  },
  Ressource: async () => {
    const [{ Ressource }, f] = await Promise.all([import("@/ecrans/prof-b/Ressource/Ressource"), donnees()]);
    return cadre(<Ressource prof={f.prof} vue={f.Ressource} />);
  },
};
