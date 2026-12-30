import { PrfDefis } from "@/ecrans/prof-a/PrfDefis/PrfDefis";
import { Annulable } from "@/ecrans/sys/EtatEnreg/Annulable";
import { EtatVide } from "@/ecrans/sys/EtatVide/EtatVide";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { maintenant } from "@/server/horloge";
import { mesClasses, prof, unId } from "@/server/prof-a/commun";
import { listeDefis, supprimeRecemment } from "@/server/prof-a/defis";

export const metadata = titre("prof-a", "PrfDefis");

export default definirPage({ nom: "prof.PrfDefis", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfDefis"
    actif="PrfDefis"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const defis = await listeDefis(tx, qui, classes, maintenant());
        const id = unId(recherche.supprime);
        const supprime = id ? await supprimeRecemment(tx, id, classes) : null;
        const apres = id && supprime !== null ? <Annulable key={id} defi={id} titre={supprime} /> : null;
        const moi = prof(qui, classes);
        const vide = Object.values(defis).every((l) => l.length === 0);
        return vide ? <EtatVide {...moi} apres={apres} /> : <PrfDefis prof={moi} defis={defis} apres={apres} />;
      })
    }
  />
));
