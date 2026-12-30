import { PrfRecherche } from "@/ecrans/prof-b/PrfRecherche/PrfRecherche";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof } from "@/server/prof-a/commun";

export const metadata = titre("prof-b", "PrfRecherche");

export default definirPage({ nom: "prof.PrfRecherche", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfRecherche"
    actif={null}
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        return <PrfRecherche prof={prof(qui, await mesClasses(tx, qui))} depart={null} />;
      })
    }
  />
));
