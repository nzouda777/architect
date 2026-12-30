import { PrfMateriel } from "@/ecrans/prof-b/PrfMateriel/PrfMateriel";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { choisir, mesClasses, prof } from "@/server/prof-a/commun";
import { maintenant } from "@/server/horloge";
import { lireMateriel } from "@/server/prof-b/materiel";

export const metadata = titre("prof-b", "PrfMateriel");

export default definirPage({ nom: "prof.PrfMateriel", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfMateriel"
    actif="PrfBiblio"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = choisir(classes, recherche.classe);
        return <PrfMateriel key={classe?.id} prof={prof(qui, classes, classe?.id)} vue={await lireMateriel(tx, qui, classes, classe, maintenant())} />;
      })
    }
  />
));
