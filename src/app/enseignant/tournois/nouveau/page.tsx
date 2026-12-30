import { PrfTournoi } from "@/ecrans/prof-a/PrfTournoi/PrfTournoi";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { redirect } from "next/navigation";
import { route } from "@/routes";
import { maintenant } from "@/server/horloge";
import { choisir, mesClasses, prof } from "@/server/prof-a/commun";
import { formulaireTournoi } from "@/server/prof-a/tournoi";
import { estArrete } from "@/server/securite/drapeaux";

export const metadata = titre("prof-a", "PrfTournoi");

export default definirPage({ nom: "prof.PrfTournoi", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfTournoi"
    actif="PrfDefis"
    quoi="page"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = choisir(classes, recherche.classe);
        if (!classe) redirect(route("PrfNouvelle"));
        const vue = await formulaireTournoi(tx, qui, classe, classes, maintenant());
        return <PrfTournoi key={classe.id} prof={prof(qui, classes, classe.id)} vue={{ ...vue, arrete: await estArrete("tournois") }} />;
      })
    }
  />
));
