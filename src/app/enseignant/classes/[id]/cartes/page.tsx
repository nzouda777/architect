import { PrfCartes } from "@/ecrans/prof-a/PrfCartes/PrfCartes";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { courte, enseigne, mesClasses, prof, unId } from "@/server/prof-a/commun";
import { cartes } from "@/server/prof-a/eleves";

export const metadata = titre("prof-a", "PrfCartes");

export default definirPage({ nom: "prof.PrfCartes", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: enseigne } }, ({ qui, params, recherche, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfCartes"
    actif="Classe"
    quoi="classe"
    classe={params.id}
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = classes.find((c) => c.id === params.id);
        const vue = classe && (await cartes(tx, courte(classe), unId(recherche.eleve)));
        if (!vue) notFound();
        return <PrfCartes key={vue.eleve ?? "classe"} prof={prof(qui, classes, vue.classe.id)} vue={vue} />;
      })
    }
  />
));
