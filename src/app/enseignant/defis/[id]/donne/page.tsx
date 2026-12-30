import { PrfDefiOk } from "@/ecrans/prof-a/PrfDefiOk/PrfDefiOk";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { maintenant } from "@/server/horloge";
import { mesClasses, monDefi, prof } from "@/server/prof-a/commun";
import { defiDonne } from "@/server/prof-a/defis";

export const metadata = titre("prof-a", "PrfDefiOk");

export default definirPage({ nom: "prof.PrfDefiOk", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: (tx, id, qui) => monDefi(tx, id, qui) } }, ({ qui, params, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfDefiOk"
    actif="PrfDefis"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const defi = await defiDonne(tx, params.id ?? "", maintenant());
        if (!defi) notFound();
        return <PrfDefiOk prof={prof(qui, await mesClasses(tx, qui))} defi={defi} />;
      })
    }
  />
));
