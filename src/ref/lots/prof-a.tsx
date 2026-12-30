import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["prof-a", "cpt"]}>{ecran}</Textes>;
const donnees = () => import("@/fixtures/prof-a");

export const profA: Registre = {
  PrfAccueil: async () => {
    const [{ PrfAccueil }, f] = await Promise.all([import("@/ecrans/prof-a/PrfAccueil/PrfAccueil"), donnees()]);
    return cadre(<PrfAccueil prof={f.prof} accueil={f.PrfAccueil} />);
  },
  PrfOrganiser: async () => {
    const [{ PrfOrganiser }, f] = await Promise.all([import("@/ecrans/prof-a/PrfOrganiser/PrfOrganiser"), donnees()]);
    return cadre(<PrfOrganiser prof={f.prof} depart={f.PrfOrganiser} />);
  },
  PrfVide: async () => {
    const [{ PrfVide }, f] = await Promise.all([import("@/ecrans/prof-a/PrfVide/PrfVide"), donnees()]);
    return cadre(<PrfVide prof={f.prof} prenom="Sophie" classe={null} tableau="quiz" />);
  },
  PrfNouvelle: async () => {
    const [{ PrfNouvelle }, f] = await Promise.all([import("@/ecrans/prof-a/PrfNouvelle/PrfNouvelle"), donnees()]);
    return cadre(<PrfNouvelle prof={f.prof} depart={f.PrfNouvelle} />);
  },
  Classe: async () => {
    const [{ Classe }, f] = await Promise.all([import("@/ecrans/prof-a/Classe/Classe"), donnees()]);
    return cadre(<Classe prof={f.prof} classe={f.Classe} />);
  },
  PrfEleves: async () => {
    const [{ PrfEleves }, f] = await Promise.all([import("@/ecrans/prof-a/PrfEleves/PrfEleves"), donnees()]);
    return cadre(<PrfEleves prof={f.prof} {...f.PrfEleves} />);
  },
  PrfCartes: async () => {
    const [{ PrfCartes }, f] = await Promise.all([import("@/ecrans/prof-a/PrfCartes/PrfCartes"), donnees()]);
    return cadre(<PrfCartes prof={f.prof} vue={f.PrfCartes} />);
  },
  PrfFiche: async () => {
    const [{ PrfFiche }, f] = await Promise.all([import("@/ecrans/prof-a/PrfFiche/PrfFiche"), donnees()]);
    return cadre(<PrfFiche prof={f.prof} fiche={f.PrfFiche} />);
  },
  PrfDefis: async () => {
    const [{ PrfDefis }, f] = await Promise.all([import("@/ecrans/prof-a/PrfDefis/PrfDefis"), donnees()]);
    return cadre(<PrfDefis prof={f.prof} defis={f.PrfDefis} />);
  },
  PrfDefi: async () => {
    const [{ PrfDefi }, f] = await Promise.all([import("@/ecrans/prof-a/PrfDefi/PrfDefi"), donnees()]);
    return cadre(<PrfDefi prof={f.prof} vue={f.PrfDefi} />);
  },
  PrfDefiOk: async () => {
    const [{ PrfDefiOk }, f] = await Promise.all([import("@/ecrans/prof-a/PrfDefiOk/PrfDefiOk"), donnees()]);
    return cadre(<PrfDefiOk prof={f.prof} defi={f.PrfDefiOk} />);
  },
  PrfResultats: async () => {
    const [{ PrfResultats }, f] = await Promise.all([import("@/ecrans/prof-a/PrfResultats/PrfResultats"), donnees()]);
    return cadre(<PrfResultats prof={f.prof} resultats={f.PrfResultats} />);
  },
  PrfCorrection: async () => {
    const [{ PrfCorrection }, f] = await Promise.all([import("@/ecrans/prof-a/PrfCorrection/PrfCorrection"), donnees()]);
    return cadre(<PrfCorrection prof={f.prof} travail={f.PrfCorrection} />);
  },
  Suivi: async () => {
    const [{ Suivi }, f] = await Promise.all([import("@/ecrans/prof-a/Suivi/Suivi"), donnees()]);
    return cadre(<Suivi prof={f.prof} suivi={f.Suivi} />);
  },
  PrfTournoi: async () => {
    const [{ PrfTournoi }, f] = await Promise.all([import("@/ecrans/prof-a/PrfTournoi/PrfTournoi"), donnees()]);
    return cadre(<PrfTournoi prof={f.prof} vue={f.PrfTournoi} />);
  },
  PrfDirect: async () => {
    const [{ PrfDirect }, f] = await Promise.all([import("@/ecrans/prof-a/PrfDirect/PrfDirect"), donnees()]);
    return cadre(<PrfDirect partie={f.PrfDirect} />);
  },
  PrfDirectOk: async () => {
    const [{ PrfDirect }, f] = await Promise.all([import("@/ecrans/prof-a/PrfDirect/PrfDirect"), donnees()]);
    return cadre(<PrfDirect partie={f.PrfDirect} revelee estimation="presque_tous" />);
  },
};
