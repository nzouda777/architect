import { PrfCourriel } from "@/ecrans/prof-b/PrfCourriel/PrfCourriel";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { mesClasses, prof } from "@/server/prof-a/commun";

export const metadata = titre("prof-b", "PrfCourriel");

export default definirPage({ nom: "prof.PrfCourriel", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfCourriel"
    actif={null}
    quoi="compte"
    contenu={() =>
      lire(async (tx) => {
        return <PrfCourriel prof={prof(qui, await mesClasses(tx, qui))} />;
      })
    }
  />
));
