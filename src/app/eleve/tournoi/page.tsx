import { ElvTournoi } from "@/ecrans/eleve/ElvTournoi/ElvTournoi";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireTournoi } from "@/server/eleve/tournois";

export const metadata = titre("eleve", "ElvTournoi");

/** `?tournoi=` : un autre de mes tournois. Celui de quelqu'un d'autre est ignoré, sans le dire. */
export default definirPage({ nom: "eleve.ElvTournoi", acces: { genre: "eleve" } }, ({ qui, lire, recherche }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    ecran={async (tx) => {
      const d = await lireTournoi(tx, qui, recherche.tournoi);
      return <ElvTournoi key={d.tournoi?.id ?? ""} {...d} />;
    }}
  />
));
