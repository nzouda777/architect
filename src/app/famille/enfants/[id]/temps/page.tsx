import { FamTemps } from "@/ecrans/fam/FamTemps/FamTemps";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreEnfant, estMonEnfant, lireReglages } from "@/server/fam/lectures";

export const metadata = titre("fam", "FamTemps");

export default definirPage({ nom: "fam.FamTemps", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, ({ qui, params, lire }) => (
  <PageFamille>{lire(async (tx) => <FamTemps {...(await cadreEnfant(tx, qui, params.id!))} {...(await lireReglages(tx, params.id!))} />)}</PageFamille>
));
