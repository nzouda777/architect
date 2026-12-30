import { PrfPartage } from "@/ecrans/prof-b/PrfPartage/PrfPartage";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof, unId } from "@/server/prof-a/commun";
import { formulairePartage } from "@/server/prof-b/biblio";

export const metadata = titre("prof-b", "PrfPartage");

export default definirPage({ nom: "prof.PrfPartage", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfPartage"
    actif="PrfBiblio"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const vue = await formulairePartage(tx, qui, unId(recherche.jeu));
        return <PrfPartage key={vue.depart.jeu} prof={prof(qui, await mesClasses(tx, qui))} vue={vue} />;
      })
    }
  />
));
