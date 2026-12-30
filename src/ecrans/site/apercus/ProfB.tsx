import { Ressource as EcranRessource } from "@/ecrans/prof-b/Ressource/Ressource";
import { Studio as EcranStudio } from "@/ecrans/prof-b/Studio/Studio";
import * as f from "@/fixtures/prof-b";
import { Textes } from "@/i18n/Textes";

// Les vrais écrans, avec les données inventées de la maquette. L'aperçu les rend inertes.
export const Studio = () => (
  <Textes lots={["prof-b", "prof-a", "cpt"]}>
    <EcranStudio prof={f.prof} vue={f.Studio} />
  </Textes>
);
export const Ressource = () => (
  <Textes lots={["prof-b", "prof-a", "cpt"]}>
    <EcranRessource prof={f.prof} vue={f.Ressource} />
  </Textes>
);
