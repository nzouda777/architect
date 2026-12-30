import { FamBilan as Bilan } from "@/ecrans/fam/FamBilan/FamBilan";
import { FamTemps as Temps } from "@/ecrans/fam/FamTemps/FamTemps";
import * as exemple from "@/fixtures/fam";
import { Textes } from "@/i18n/Textes";

// Les vrais écrans de la famille, avec les personnes inventées des maquettes. L'aperçu est inerte : aucun bouton ne part.
export const FamBilan = () => (
  <Textes lots={["fam", "cpt"]}>
    <Bilan {...exemple.FamBilan} />
  </Textes>
);
export const FamTemps = () => (
  <Textes lots={["fam", "cpt"]}>
    <Temps {...exemple.FamTemps} />
  </Textes>
);
