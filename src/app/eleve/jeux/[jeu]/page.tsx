import { redirect } from "next/navigation";
import { ElvPanne } from "@/ecrans/eleve/ElvPanne/ElvPanne";
import { modeleDe } from "@/ecrans/eleve/jeux";
import { PageEleve } from "@/ecrans/eleve/PageEleve";
import { Ferme, Jeu } from "@/ecrans/jeux/Jeu/Jeu";
import { titre } from "@/i18n/titre";
import { reglesDe } from "@/jeux/regles";
import { lieuDe } from "@/jeux/partie";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireIntro } from "@/server/jeux/parties";

export const metadata = titre("jeux", "Partie");

/** Tous les jeux de l'élève. L'adresse dit le jeu, `?defi=` le devoir, `?jeu=` un jeu précis. Ouvrir la page ne crée aucune partie. */
export default definirPage({ nom: "jeux.Jeu", acces: { genre: "eleve" } }, ({ qui, params, recherche, lire }) => (
  <PageEleve
    qui={qui}
    lire={lire}
    lots={["jeux"]}
    ecran={async (tx) => {
      const modele = modeleDe(params.jeu ?? "");
      if (!modele || !reglesDe(modele)) return <ElvPanne bientot={modele !== null} />;
      const lieu = lieuDe(modele, recherche);
      const r = lieu ? await lireIntro(tx, qui, lieu) : { etat: "absent" as const };
      if (r.etat === "pause") redirect(route("ElvPause"));
      if (r.etat !== "pret") return <Ferme refus={r.etat} modele={modele} defi={Boolean(lieu?.defi)} />;
      return <Jeu key={JSON.stringify(lieu)} lieu={lieu!} intro={r.intro} />;
    }}
  />
));
