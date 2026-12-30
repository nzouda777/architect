import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["sys", "cpt"]}>{ecran}</Textes>;

export const sys: Registre = {
  Sit404: async () => {
    const { Sit404 } = await import("@/ecrans/sys/Sit404/Sit404");
    return <Sit404 />;
  },
  SitPanne: async () => {
    const { SitPanne } = await import("@/ecrans/sys/SitPanne/SitPanne");
    return <SitPanne />;
  },
  EtatSession: async () => {
    const { EtatSession } = await import("@/ecrans/sys/EtatSession/EtatSession");
    return cadre(<EtatSession />);
  },
  EtatRefus: async () => {
    const { EtatRefus } = await import("@/ecrans/sys/EtatRefus/EtatRefus");
    return cadre(<EtatRefus public="enseignant" retour="/enseignant" />);
  },
  EtatSuppr: async () => {
    const { EtatSuppr } = await import("@/ecrans/sys/EtatSuppr/EtatSuppr");
    return cadre(<EtatSuppr abonnement retour="/famille" />);
  },
  EtatSupprOk: async () => {
    const { EtatSupprOk } = await import("@/ecrans/sys/EtatSupprOk/EtatSupprOk");
    return cadre(<EtatSupprOk date="28 janvier 2027" />);
  },
  EtatCharge: async () => {
    const [{ EtatCharge }, f] = await Promise.all([import("@/ecrans/sys/EtatCharge/EtatCharge"), import("@/fixtures/prof-a")]);
    return cadre(<EtatCharge {...f.prof} />);
  },
  EtatVide: async () => {
    const [{ EtatVide }, f] = await Promise.all([import("@/ecrans/sys/EtatVide/EtatVide"), import("@/fixtures/prof-a")]);
    return cadre(<EtatVide {...f.prof} />);
  },
  EtatErreur: async () => {
    const [{ EtatErreur }, f] = await Promise.all([import("@/ecrans/sys/EtatErreur/EtatErreur"), import("@/fixtures/prof-a")]);
    return cadre(<EtatErreur {...f.prof} />);
  },
  EtatEnreg: async () => {
    const [{ EtatEnreg }, f] = await Promise.all([import("@/ecrans/sys/EtatEnreg/EtatEnreg"), import("@/fixtures/prof-a")]);
    return cadre(<EtatEnreg {...f.prof} {...f.EtatEnreg} />);
  },
};
