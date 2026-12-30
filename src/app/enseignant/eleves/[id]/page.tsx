import { PrfFiche } from "@/ecrans/prof-a/PrfFiche/PrfFiche";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { maintenant } from "@/server/horloge";
import { mesClasses, prof, suitEleve } from "@/server/prof-a/commun";
import { fiche } from "@/server/prof-a/suivi";

export const metadata = titre("prof-a", "PrfFiche");

export default definirPage({ nom: "prof.PrfFiche", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: suitEleve } }, ({ qui, params, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfFiche"
    actif="Suivi"
    quoi="fiche"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const vue = await fiche(tx, qui, params.id ?? "", classes, maintenant());
        if (!vue) notFound();
        return <PrfFiche key={vue.id} prof={prof(qui, classes, vue.classe.id)} fiche={vue} />;
      })
    }
  />
));
