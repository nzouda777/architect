import { Ressource } from "@/ecrans/prof-b/Ressource/Ressource";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { leconLisible, lireRessource } from "@/server/prof-b/ressource";

export const metadata = titre("prof-b", "Ressource");

export default definirPage({ nom: "prof.Ressource", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: (tx, id) => leconLisible(tx, id) } }, ({ qui, params, lire }) => (
  <PageProfB
    qui={qui}
    ecran="Ressource"
    actif="PrfBiblio"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const vue = await lireRessource(tx, qui, params.id ?? "", classes);
        if (!vue) notFound();
        return <Ressource key={vue.lecon} prof={prof(qui, classes)} vue={vue} />;
      })
    }
  />
));
