import { EcoImport } from "@/ecrans/ecole/EcoImport/EcoImport";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireImport } from "@/server/ecole/importer";
import { estImportIci } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoImport");

export default definirPage({ nom: "ecole.EcoImport", acces: { genre: "adulte", espace: "ecole" }, ligne: { champ: "id", droit: estImportIci } }, ({ qui, params, lire }) => (
  <PageEcole>{lire((tx) => lireImport(tx, qui, params.id!)).then((d) => <EcoImport {...d} />)}</PageEcole>
));
