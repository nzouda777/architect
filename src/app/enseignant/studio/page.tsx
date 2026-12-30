import { Studio } from "@/ecrans/prof-b/Studio/Studio";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { choisir, mesClasses, prof, unId } from "@/server/prof-a/commun";
import { ouvrirStudio } from "@/server/prof-b/studio";

export const metadata = titre("prof-b", "Studio");

export default definirPage({ nom: "prof.Studio", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="Studio"
    actif="Studio"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = choisir(classes, recherche.classe);
        const vue = await ouvrirStudio(tx, qui, classe, unId(recherche.jeu));
        if (!vue) notFound();
        return <Studio key={vue.jeu} prof={prof(qui, classes, classe?.id)} vue={vue} />;
      })
    }
  />
));
