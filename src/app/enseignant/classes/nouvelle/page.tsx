import { PrfNouvelle } from "@/ecrans/prof-a/PrfNouvelle/PrfNouvelle";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof } from "@/server/prof-a/commun";

export const metadata = titre("prof-a", "PrfNouvelle");

export default definirPage({ nom: "prof.PrfNouvelle", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfNouvelle"
    actif="Classe"
    quoi="page"
    contenu={() =>
      lire(async (tx) => <PrfNouvelle prof={prof(qui, await mesClasses(tx, qui))} />)
    }
  />
));
