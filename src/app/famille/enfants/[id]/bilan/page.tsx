import { FamBilan } from "@/ecrans/fam/FamBilan/FamBilan";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { cadreEnfant, estMonEnfant, lireBilan } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamBilan");

export default definirPage({ nom: "fam.FamBilan", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, ({ qui, params, lire }) => (
  <PageFamille>
    {lire(async (tx) => {
      const cadre = await cadreEnfant(tx, qui, params.id!);
      const bilan = await lireBilan(tx, cadre.enfant.id);
      return <FamBilan {...cadre} bilan={bilan} pdf={bilan && `${route("FamBilan", { id: cadre.enfant.id })}/pdf`} />;
    })}
  </PageFamille>
));
