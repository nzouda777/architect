import { FamDonnees } from "@/ecrans/fam/FamDonnees/FamDonnees";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireAccords } from "@/server/fam/donnees";
import { cadreEnfant, estMonEnfant } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamDonnees");

export default definirPage({ nom: "fam.FamDonnees", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, ({ qui, params, lire }) => (
  <PageFamille>
    {lire(async (tx) => {
      const cadre = await cadreEnfant(tx, qui, params.id!);
      const { id } = cadre.enfant;
      return <FamDonnees {...cadre} {...(await lireAccords(tx, id))} liens={{ corriger: `${route("FamEnfant")}?enfant=${id}`, supprimer: `${route("FamDonnees", { id })}/supprimer` }} />;
    })}
  </PageFamille>
));
