import { PrfResultats } from "@/ecrans/prof-a/PrfResultats/PrfResultats";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { maintenant } from "@/server/horloge";
import { mesClasses, monDefi, prof } from "@/server/prof-a/commun";
import { resultats } from "@/server/prof-a/defis";

export const metadata = titre("prof-a", "PrfResultats");

export default definirPage({ nom: "prof.PrfResultats", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: (tx, id, qui) => monDefi(tx, id, qui) } }, ({ qui, params, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfResultats"
    actif="PrfDefis"
    quoi="resultats"
    contenu={() =>
      lire(async (tx) => {
        const vue = await resultats(tx, qui, params.id ?? "", maintenant());
        if (!vue) notFound();
        return <PrfResultats key={vue.id} prof={prof(qui, await mesClasses(tx, qui), vue.classe.id)} resultats={vue} />;
      })
    }
  />
));
