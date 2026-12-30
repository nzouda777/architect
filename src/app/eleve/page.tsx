import { ElvPause } from "@/ecrans/eleve/ElvPause/ElvPause";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { Monde } from "@/ecrans/jeux/Monde/Monde";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireMonde, lirePause } from "@/server/eleve/accueil";

export const metadata = titre("eleve", "Monde");

/** L'archipel, ou la pause quand le temps de jeu est fini. */
export default definirPage({ nom: "eleve.Monde", acces: { genre: "eleve" } }, ({ qui, lire }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    lots={["jeux"]}
    ecran={async (tx) => {
      const pause = await lirePause(tx, qui);
      return pause ? <ElvPause {...pause} /> : <Monde {...(await lireMonde(tx, qui))} />;
    }}
  />
));
