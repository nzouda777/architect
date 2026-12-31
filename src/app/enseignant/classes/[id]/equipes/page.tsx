import { notFound } from "next/navigation";
import { PageProf } from "@/ecrans/prof-a/Page";
import { PrfEquipes } from "@/ecrans/prof-a/PrfEquipes/PrfEquipes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { enseigne, mesClasses, prof, unId } from "@/server/prof-a/commun";
import { lireEquipes } from "@/server/prof-a/equipes";

export const metadata = titre("prof-a", "PrfEquipes");

/** Sans maquette : ouverte par « Ajouter », dans la page de la classe. */
export default definirPage({ nom: "prof.PrfEquipes", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: enseigne } }, ({ qui, params, recherche, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfEquipes"
    actif="Classe"
    quoi="classe"
    classe={params.id}
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = classes.find((c) => c.id === params.id);
        if (!classe) notFound();
        const vue = await lireEquipes(tx, qui, classe, unId(recherche.jeu));
        return <PrfEquipes key={vue.jeu ?? ""} prof={prof(qui, classes, classe.id)} vue={vue} />;
      })
    }
  />
));
