import { PrfEleves } from "@/ecrans/prof-a/PrfEleves/PrfEleves";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { maintenant } from "@/server/horloge";
import { enseigne, mesClasses, prof } from "@/server/prof-a/commun";
import { accords } from "@/server/prof-a/eleves";

export const metadata = titre("prof-a", "PrfEleves");

export default definirPage({ nom: "prof.PrfEleves", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: enseigne } }, ({ qui, params, lire }) => (
  <PageProf
    qui={qui}
    ecran="PrfEleves"
    actif="Classe"
    quoi="classe"
    classe={params.id}
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = classes.find((c) => c.id === params.id);
        if (!classe) notFound();
        return <PrfEleves prof={prof(qui, classes, classe.id)} classe={{ id: classe.id, nom: classe.nom, mixte: classe.annee === null }} accords={await accords(tx, classe.id, maintenant())} />;
      })
    }
  />
));
