import { EcoAccueil } from "@/ecrans/ecole/EcoAccueil/EcoAccueil";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireAccueilEcole } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoAccueil");

export default definirPage({ nom: "ecole.EcoAccueil", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireAccueilEcole(tx, qui)).then((d) => <EcoAccueil {...d} />)}</PageEcole>
));
