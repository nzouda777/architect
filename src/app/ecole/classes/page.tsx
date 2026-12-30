import { EcoClasses } from "@/ecrans/ecole/EcoClasses/EcoClasses";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireClasses } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoClasses");

export default definirPage({ nom: "ecole.EcoClasses", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireClasses(tx, qui)).then((d) => <EcoClasses {...d} />)}</PageEcole>
));
