import { ElvPause } from "@/ecrans/eleve/ElvPause/ElvPause";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { Arcade } from "@/ecrans/jeux/Arcade/Arcade";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lirePause } from "@/server/eleve/accueil";
import { lireArcade } from "@/server/jeux/arcade";

export const metadata = titre("jeux", "Arcade");

/** Le deuxième archipel, ou la pause quand le temps de jeu est fini. */
export default definirPage({ nom: "jeux.Arcade", acces: { genre: "eleve" } }, ({ qui, lire }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    lots={["jeux"]}
    ecran={async (tx) => {
      const pause = await lirePause(tx, qui);
      return pause ? <ElvPause {...pause} /> : <Arcade {...(await lireArcade(tx, qui))} />;
    }}
  />
));
