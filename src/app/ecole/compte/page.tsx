import { EcoCompte } from "@/ecrans/ecole/EcoCompte/EcoCompte";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireCompte } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoCompte");

export default definirPage({ nom: "ecole.EcoCompte", acces: { genre: "adulte", espace: "ecole" } }, ({ qui, lire }) => (
  <PageEcole>{lire((tx) => lireCompte(tx, qui)).then((d) => <EcoCompte {...d} />)}</PageEcole>
));
