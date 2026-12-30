import { PrfPlan } from "@/ecrans/prof-b/PrfPlan/PrfPlan";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { choisir, mesClasses, prof } from "@/server/prof-a/commun";
import { maintenant } from "@/server/horloge";
import { lirePlan } from "@/server/prof-b/plan";

export const metadata = titre("prof-b", "PrfPlan");

export default definirPage({ nom: "prof.PrfPlan", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfPlan"
    actif="PrfPlan"
    quoi="plan"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = choisir(classes, recherche.classe);
        const vue = await lirePlan(tx, classes, classe, recherche.semaine, maintenant());
        return <PrfPlan key={`${classe?.id}:${vue.jours[0]?.iso}`} prof={prof(qui, classes, classe?.id)} vue={vue} />;
      })
    }
  />
));
