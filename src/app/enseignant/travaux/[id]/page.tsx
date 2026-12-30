import { PrfCorrection } from "@/ecrans/prof-a/PrfCorrection/PrfCorrection";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { mesClasses, monTravail, prof } from "@/server/prof-a/commun";
import { travail } from "@/server/prof-a/correction";

export const metadata = titre("prof-a", "PrfCorrection");

export default definirPage({ nom: "prof.PrfCorrection", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: monTravail } }, ({ qui, params, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfCorrection"
    actif="PrfDefis"
    quoi="travail"
    contenu={() =>
      lire(async (tx) => {
        const vue = await travail(tx, qui, params.id ?? "");
        if (!vue) notFound();
        return <PrfCorrection key={vue.id} prof={prof(qui, await mesClasses(tx, qui))} travail={vue} />;
      })
    }
  />
));
