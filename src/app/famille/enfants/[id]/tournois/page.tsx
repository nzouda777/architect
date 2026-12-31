import { FamTournois } from "@/ecrans/fam/FamTournois/FamTournois";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreEnfant, estMonEnfant } from "@/server/fam/lectures";
import { lireTournois } from "@/server/fam/tournois";

export const metadata = titre("fam", "FamTournois");

/** Sans maquette : ouverte depuis « Données et accord », ou depuis l'accueil quand un score vient d'être refusé. */
export default definirPage({ nom: "fam.FamTournois", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, ({ qui, params, lire }) => (
  <PageFamille>{lire(async (tx) => <FamTournois {...(await cadreEnfant(tx, qui, params.id!))} tournois={await lireTournois(tx, qui, params.id!)} />)}</PageFamille>
));
