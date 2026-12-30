import { PrfDefi } from "@/ecrans/prof-a/PrfDefi/PrfDefi";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound, redirect } from "next/navigation";
import { route } from "@/routes";
import { maintenant } from "@/server/horloge";
import { mesClasses, prof, unId } from "@/server/prof-a/commun";
import { formulaireDefi } from "@/server/prof-a/defis";

export const metadata = titre("prof-a", "PrfDefi");

export default definirPage({ nom: "prof.PrfDefi", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfDefi"
    actif="PrfDefis"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        if (!classes.length) redirect(route("PrfNouvelle"));
        const voulu = { classe: unId(recherche.classe), jeu: unId(recherche.jeu), eleve: unId(recherche.eleve), groupe: unId(recherche.groupe), aider: unId(recherche.aider), defi: unId(recherche.defi), notion: recherche.notion };
        const vue = await formulaireDefi(tx, qui, classes, voulu, maintenant());
        if (!vue) notFound();
        return <PrfDefi key={`${vue.classe.id}:${vue.defi?.id ?? ""}:${JSON.stringify(recherche)}`} prof={prof(qui, classes, vue.classe.id)} vue={vue} />;
      })
    }
  />
));
