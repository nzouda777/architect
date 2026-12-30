import { PrfMessages } from "@/ecrans/prof-b/PrfMessages/PrfMessages";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { maintenant } from "@/server/horloge";
import { mesClasses, prof, unId } from "@/server/prof-a/commun";
import { lireMessagerie } from "@/server/prof-b/messagerie";

export const metadata = titre("prof-b", "PrfMessages");

export default definirPage({ nom: "prof.PrfMessages", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProfB
    qui={qui}
    ecran="PrfMessages"
    actif="PrfMessages"
    quoi="messages"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const vue = await lireMessagerie(tx, qui, classes, { avec: recherche.avec, eleve: unId(recherche.eleve) }, maintenant());
        return <PrfMessages key={vue.ouverte?.cle ?? ""} prof={prof(qui, classes)} vue={vue} />;
      })
    }
  />
));
