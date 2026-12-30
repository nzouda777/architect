import { FamCopie } from "@/ecrans/fam/FamCopie/FamCopie";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { dateLongue } from "@/i18n/echeance";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { etatCopie } from "@/server/fam/donnees";
import { cadreEnfant, estMonEnfant } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamCopie");

export default definirPage({ nom: "fam.FamCopie", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, ({ qui, params, lire }) => (
  <PageFamille>
    {lire(async (tx) => {
      const cadre = await cadreEnfant(tx, qui, params.id!);
      const e = await etatCopie(tx, cadre.enfant.id, qui.userId);
      return <FamCopie {...cadre} courriel={qui.courriel} copie={e.etat === "prete" ? { etat: "prete", avant: dateLongue(e.avant), fichier: `${route("FamCopie", { id: cadre.enfant.id })}/fichier` } : e} />;
    })}
  </PageFamille>
));
