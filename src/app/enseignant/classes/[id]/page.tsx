import { Classe } from "@/ecrans/prof-a/Classe/Classe";
import { PageProf } from "@/ecrans/prof-a/Page";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { notFound } from "next/navigation";
import { maintenant } from "@/server/horloge";
import { courte, enseigne, mesClasses, prof } from "@/server/prof-a/commun";
import { vueClasse } from "@/server/prof-a/classe";

export const metadata = titre("prof-a", "Classe");

export default definirPage({ nom: "prof.Classe", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: enseigne } }, ({ qui, params, lire }) => (
  <PageProf
    qui={qui}
    ecran="Classe"
    actif="Classe"
    quoi="classe"
    classe={params.id}
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const classe = classes.find((c) => c.id === params.id);
        if (!classe) notFound();
        return <Classe key={classe.id} prof={prof(qui, classes, classe.id)} classes={classes.map(courte)} classe={await vueClasse(tx, qui, classe, maintenant())} />;
      })
    }
  />
));
