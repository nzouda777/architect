import { FamMessages } from "@/ecrans/fam/FamMessages/FamMessages";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireMessagerie } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamMessages");

export default definirPage({ nom: "fam.FamMessages", acces: { genre: "adulte", espace: "famille" } }, ({ qui, recherche, lire }) => (
  <PageFamille>{lire((tx) => lireMessagerie(tx, qui, recherche.avec)).then((d) => <FamMessages {...d} />)}</PageFamille>
));
