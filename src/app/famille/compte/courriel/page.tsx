import { FamCourriel } from "@/ecrans/fam/FamCourriel/FamCourriel";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreFamille } from "@/server/fam/lectures";

export const metadata = titre("cpt", "Courriel");

export default definirPage({ nom: "fam.FamCourriel", acces: { genre: "adulte", espace: "famille" } }, ({ qui, lire }) => <PageFamille>{lire(async (tx) => { const { enfant, utilisateur } = await cadreFamille(tx, qui); return <FamCourriel enfant={enfant} utilisateur={utilisateur} />; })}</PageFamille>);
