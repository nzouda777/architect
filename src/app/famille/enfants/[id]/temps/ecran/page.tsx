import { ElvPause } from "@/ecrans/eleve/ElvPause/ElvPause";
import { Chargement } from "@/ecrans/fam/Chargement";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lirePauseParent } from "@/server/eleve/accueil";
import { texteEleve } from "@/server/eleve/commun";
import { cadreEnfant, estMonEnfant, lireReglages } from "@/server/fam/lectures";

export const metadata = titre("eleve", "ElvPause");

/** « Voir l'écran », depuis FamTemps : l'écran de pause de cet enfant, vu par son parent. */
export default definirPage({ nom: "fam.ElvPause", acces: { genre: "adulte", espace: "famille" }, ligne: { champ: "id", droit: estMonEnfant } }, ({ qui, params, lire }) => (
  <Textes lots={["eleve", "cpt"]}>
    <Chargement texte={texteEleve("commun.attente")}>
      {lire(async (tx) => {
        const { enfant } = await cadreEnfant(tx, qui, params.id!);
        return <ElvPause {...(await lirePauseParent(tx, enfant, Number((await lireReglages(tx, enfant.id)).reglages.ecole)))} />;
      })}
    </Chargement>
  </Textes>
));
