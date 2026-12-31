import { redirect } from "next/navigation";
import { ElvFinale } from "@/ecrans/eleve/ElvFinale/ElvFinale";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { texteEleve } from "@/server/eleve/commun";
import { lireFinale } from "@/server/eleve/tournois";

export const metadata = titre("eleve", "ElvFinale");

export default definirPage({ nom: "eleve.ElvFinale", acces: { genre: "eleve" } }, ({ qui, lire, recherche }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    ecran={async (tx) => {
      const d = await lireFinale(tx, qui, recherche.tournoi, (cle, v) => (cle === "le" ? texteEleve("ElvFinale.le", v ?? { date: "", heure: "" }) : texteEleve(`ElvFinale.${cle}`)));
      if (!d) redirect(route("ElvTournoi"));
      return <ElvFinale {...d} />;
    }}
  />
));
