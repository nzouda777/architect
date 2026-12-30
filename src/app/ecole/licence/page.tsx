import { EcoLicence } from "@/ecrans/ecole/EcoLicence/EcoLicence";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireLicence } from "@/server/ecole/licences";

export const metadata = titre("ecole", "EcoLicence");

export default definirPage({ nom: "ecole.EcoLicence", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireLicence(tx, qui)).then((d) => <EcoLicence {...d} />)}</PageEcole>
));
