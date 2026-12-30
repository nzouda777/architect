import { PrfAccueil } from "@/ecrans/prof-a/PrfAccueil/PrfAccueil";
import { PrfVide } from "@/ecrans/prof-a/PrfVide/PrfVide";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { maintenant } from "@/server/horloge";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { accueil, premiereVisite, prenomDe, tableauPropose } from "@/server/prof-a/accueil";

export const metadata = titre("prof-a", "PrfAccueil");

export default definirPage({ nom: "prof.PrfAccueil", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfAccueil"
    actif="PrfAccueil"
    quoi="accueil"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const moi = prof(qui, classes);
        if (premiereVisite(classes)) return <PrfVide prof={moi} prenom={prenomDe(qui.nom)} classe={classes[0]?.id ?? null} tableau={await tableauPropose(tx, qui, classes, maintenant())} />;
        return <PrfAccueil prof={moi} accueil={await accueil(tx, qui, classes, maintenant())} />;
      })
    }
  />
));
