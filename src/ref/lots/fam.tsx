import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["fam", "cpt"]}>{ecran}</Textes>;

export const fam: Registre = {
  FamAccueil: async () => {
    const [{ FamAccueil }, f] = await Promise.all([import("@/ecrans/fam/FamAccueil/FamAccueil"), import("@/fixtures/fam")]);
    return cadre(<FamAccueil {...f.FamAccueil} />);
  },
  FamBilan: async () => {
    const [{ FamBilan }, f] = await Promise.all([import("@/ecrans/fam/FamBilan/FamBilan"), import("@/fixtures/fam")]);
    return cadre(<FamBilan {...f.FamBilan} />);
  },
  FamTemps: async () => {
    const [{ FamTemps }, f] = await Promise.all([import("@/ecrans/fam/FamTemps/FamTemps"), import("@/fixtures/fam")]);
    return cadre(<FamTemps {...f.FamTemps} />);
  },
  FamMessages: async () => {
    const [{ FamMessages }, f] = await Promise.all([import("@/ecrans/fam/FamMessages/FamMessages"), import("@/fixtures/fam")]);
    return cadre(<FamMessages {...f.FamMessages} />);
  },
  FamDonnees: async () => {
    const [{ FamDonnees }, f] = await Promise.all([import("@/ecrans/fam/FamDonnees/FamDonnees"), import("@/fixtures/fam")]);
    return cadre(<FamDonnees {...f.FamDonnees} />);
  },
  FamCopie: async () => {
    const [{ FamCopie }, f] = await Promise.all([import("@/ecrans/fam/FamCopie/FamCopie"), import("@/fixtures/fam")]);
    return cadre(<FamCopie {...f.FamCopie} />);
  },
  FamEnfant: async () => {
    const [{ FamEnfant }, f] = await Promise.all([import("@/ecrans/fam/FamEnfant/FamEnfant"), import("@/fixtures/fam")]);
    return cadre(<FamEnfant {...f.FamEnfant} />);
  },
  FamCompte: async () => {
    const [{ FamCompte }, f] = await Promise.all([import("@/ecrans/fam/FamCompte/FamCompte"), import("@/fixtures/fam")]);
    return cadre(<FamCompte {...f.FamCompte} />);
  },
};
