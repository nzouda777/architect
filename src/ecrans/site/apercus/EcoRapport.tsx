import { EcoRapport as Rapport } from "@/ecrans/ecole/EcoRapport/EcoRapport";
import * as exemple from "@/fixtures/ecole";
import { Textes } from "@/i18n/Textes";

/** Le vrai écran de l'école, avec les chiffres inventés de la maquette. L'aperçu est inerte. */
export const EcoRapport = () => (
  <Textes lots={["ecole", "cpt"]}>
    <Rapport {...exemple.EcoRapport} />
  </Textes>
);
