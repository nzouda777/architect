import { FamAccueil } from "@/ecrans/fam/FamAccueil/FamAccueil";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireAccueil } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamAccueil");

export default definirPage({ nom: "fam.FamAccueil", acces: { genre: "adulte", espace: "famille" } }, ({ qui, lire }) => (
  <PageFamille>{lire((tx) => lireAccueil(tx, qui)).then((d) => <FamAccueil {...d} />)}</PageFamille>
));
