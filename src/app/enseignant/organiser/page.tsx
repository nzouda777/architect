import { PrfOrganiser } from "@/ecrans/prof-a/PrfOrganiser/PrfOrganiser";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { blocsAccueil } from "@/server/prof-a/accueil";

export const metadata = titre("prof-a", "PrfOrganiser");

export default definirPage({ nom: "prof.PrfOrganiser", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfOrganiser"
    actif="PrfAccueil"
    quoi="page"
    contenu={() =>
      lire(async (tx) => <PrfOrganiser prof={prof(qui, await mesClasses(tx, qui))} depart={await blocsAccueil(tx, qui)} />)
    }
  />
));
