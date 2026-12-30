import { EcoDonnees } from "@/ecrans/ecole/EcoDonnees/EcoDonnees";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireVie } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoDonnees");

export default definirPage({ nom: "ecole.EcoDonnees", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireVie(tx, qui)).then((d) => <EcoDonnees {...d} />)}</PageEcole>
));
