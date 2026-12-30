import { EcoEnseignants } from "@/ecrans/ecole/EcoEnseignants/EcoEnseignants";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireEquipe } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoEnseignants");

export default definirPage({ nom: "ecole.EcoEnseignants", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireEquipe(tx, qui)).then((d) => <EcoEnseignants {...d} />)}</PageEcole>
));
