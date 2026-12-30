import { Suivi } from "@/ecrans/prof-a/Suivi/Suivi";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { redirect } from "next/navigation";
import { route } from "@/routes";
import { maintenant } from "@/server/horloge";
import { choisir, mesClasses, prof } from "@/server/prof-a/commun";
import { suivi } from "@/server/prof-a/suivi";

export const metadata = titre("prof-a", "Suivi");

export default definirPage({ nom: "prof.Suivi", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProf
    qui={qui}
    ecran="Suivi"
    actif="Suivi"
    quoi="suivi"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = choisir(classes, recherche.classe);
        if (!classe) redirect(route("PrfNouvelle"));
        return <Suivi key={classe.id} prof={prof(qui, classes, classe.id)} suivi={await suivi(tx, classe, classes, maintenant())} />;
      })
    }
  />
));
