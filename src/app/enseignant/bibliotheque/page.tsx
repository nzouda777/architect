import { PrfBiblio } from "@/ecrans/prof-b/PrfBiblio/PrfBiblio";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { bibliotheque } from "@/server/prof-b/biblio";

export const metadata = titre("prof-b", "PrfBiblio");

export default definirPage({ nom: "prof.PrfBiblio", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfBiblio"
    actif="PrfBiblio"
    quoi="biblio"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        return <PrfBiblio prof={prof(qui, classes)} vue={await bibliotheque(tx, qui, classes, recherche.partage === "ok")} />;
      })
    }
  />
));
