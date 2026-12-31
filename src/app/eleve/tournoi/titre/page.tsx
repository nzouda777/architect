import { redirect } from "next/navigation";
import { ElvTitre } from "@/ecrans/eleve/ElvTitre/ElvTitre";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireTitre } from "@/server/eleve/tournois";

export const metadata = titre("eleve", "ElvTitre");

/** Sans titre ce mois-ci, on revient au tournoi : aucun écran ne dit « tu n'as pas gagné ». */
export default definirPage({ nom: "eleve.ElvTitre", acces: { genre: "eleve" } }, ({ qui, lire }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    ecran={async (tx) => {
      const d = await lireTitre(tx, qui);
      if (!d) redirect(route("ElvTournoi"));
      return <ElvTitre {...d} />;
    }}
  />
));
