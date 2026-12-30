import { EcoRapport } from "@/ecrans/ecole/EcoRapport/EcoRapport";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireRapportEcole } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoRapport");

export default definirPage({ nom: "ecole.EcoRapport", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireRapportEcole(tx, qui)).then((d) => <EcoRapport {...d} />)}</PageEcole>
));
