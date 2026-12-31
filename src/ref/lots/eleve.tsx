import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";
import type { Registre } from "../types";

const cadre = (ecran: ReactNode) => <Textes lots={["eleve", "cpt"]}>{ecran}</Textes>;

export const eleve: Registre = {
  ElvMaison: async () => {
    const [{ ElvMaison }, f] = await Promise.all([import("@/ecrans/eleve/ElvMaison/ElvMaison"), import("@/fixtures/ElvMaison")]);
    return cadre(<ElvMaison {...f.ElvMaison} />);
  },
  ElvBienvenue: async () => {
    const [{ ElvBienvenue }, f] = await Promise.all([import("@/ecrans/eleve/ElvBienvenue/ElvBienvenue"), import("@/fixtures/eleve")]);
    return cadre(<ElvBienvenue {...f.ElvBienvenue} />);
  },
  ElvClasses: async () => {
    const [{ ElvClasses }, f] = await Promise.all([import("@/ecrans/eleve/ElvClasses/ElvClasses"), import("@/fixtures/eleve")]);
    return cadre(<ElvClasses {...f.ElvClasses} />);
  },
  ElvTournoi: async () => {
    const [{ ElvTournoi }, f] = await Promise.all([import("@/ecrans/eleve/ElvTournoi/ElvTournoi"), import("@/fixtures/eleve")]);
    return cadre(<ElvTournoi {...f.ElvTournoi} />);
  },
  ElvFinale: async () => {
    const [{ ElvFinale }, f] = await Promise.all([import("@/ecrans/eleve/ElvFinale/ElvFinale"), import("@/fixtures/eleve")]);
    return cadre(<ElvFinale {...f.ElvFinale} />);
  },
  ElvHors: async () => {
    const [{ ElvHors }, f, { texteEleve }] = await Promise.all([import("@/ecrans/eleve/ElvHors/ElvHors"), import("@/fixtures/eleve"), import("@/server/eleve/commun")]);
    return cadre(<ElvHors {...f.ElvHors} titre={texteEleve("ElvHors.horsTitre")} texte={texteEleve("ElvHors.horsTexte")} />);
  },
  ElvTitre: async () => {
    const [{ ElvTitre }, f] = await Promise.all([import("@/ecrans/eleve/ElvTitre/ElvTitre"), import("@/fixtures/eleve")]);
    return cadre(<ElvTitre {...f.ElvTitre} />);
  },
  ElvEquipe: async () => {
    const [{ ElvEquipe }, f] = await Promise.all([import("@/ecrans/eleve/ElvEquipe/ElvEquipe"), import("@/fixtures/eleve")]);
    return cadre(<ElvEquipe {...f.ElvEquipe} />);
  },
  ElvDefi: async () => {
    const [{ ElvDefi }, f] = await Promise.all([import("@/ecrans/eleve/ElvDefi/ElvDefi"), import("@/fixtures/eleve")]);
    return cadre(<ElvDefi {...f.ElvDefi} />);
  },
  ElvLecon: async () => {
    const [{ ElvLecon }, f] = await Promise.all([import("@/ecrans/eleve/ElvLecon/ElvLecon"), import("@/fixtures/eleve")]);
    return cadre(<ElvLecon {...f.ElvLecon} />);
  },
  ElvRendu: async () => {
    const [{ ElvRendu }, f] = await Promise.all([import("@/ecrans/eleve/ElvRendu/ElvRendu"), import("@/fixtures/eleve")]);
    return cadre(<ElvRendu {...f.ElvRendu} />);
  },
  ElvProfil: async () => {
    const [{ ElvProfil }, f] = await Promise.all([import("@/ecrans/eleve/ElvProfil/ElvProfil"), import("@/fixtures/eleve")]);
    return cadre(<ElvProfil {...f.ElvProfil} />);
  },
  ElvRecherche: async () => {
    const [{ ElvRecherche }, f] = await Promise.all([import("@/ecrans/eleve/ElvRecherche/ElvRecherche"), import("@/fixtures/eleve")]);
    return cadre(<ElvRecherche {...f.ElvRecherche} />);
  },
  ElvMessages: async () => {
    const [{ ElvMessages }, f] = await Promise.all([import("@/ecrans/eleve/ElvMessages/ElvMessages"), import("@/fixtures/eleve")]);
    return cadre(<ElvMessages {...f.ElvMessages} />);
  },
  ElvPause: async () => {
    const [{ ElvPause }, f] = await Promise.all([import("@/ecrans/eleve/ElvPause/ElvPause"), import("@/fixtures/eleve")]);
    return cadre(<ElvPause {...f.ElvPause} />);
  },
  ElvReglages: async () => {
    const [{ ElvReglages }, { Espace }, f] = await Promise.all([import("@/ecrans/eleve/ElvReglages/ElvReglages"), import("@/ecrans/eleve/Espace"), import("@/fixtures/eleve")]);
    return cadre(
      <Espace cle="exemple" version={0} reglages={f.reglagesMaquette}>
        <ElvReglages {...f.ElvReglages} />
      </Espace>,
    );
  },
};
