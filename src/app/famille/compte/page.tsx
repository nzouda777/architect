import { FamCompte } from "@/ecrans/fam/FamCompte/FamCompte";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireCompte } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamCompte");

export default definirPage({ nom: "fam.FamCompte", acces: { genre: "adulte", espace: "famille" } }, ({ qui, lire }) => (
  <PageFamille>{lire((tx) => lireCompte(tx, qui)).then((d) => <FamCompte {...d} />)}</PageFamille>
));
