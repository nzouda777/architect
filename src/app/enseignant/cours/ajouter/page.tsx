import { redirect } from "next/navigation";
import { GESTES_PROF } from "@/ecrans/ia/actions";
import { CoursIA } from "@/ecrans/ia/CoursIA/CoursIA";
import { PageIA } from "@/ecrans/ia/PageIA";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { offreDe, quotaVue } from "@/server/ia/acteur";
import { moteur } from "@/server/ia/lectures";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { limiteAtteinte } from "@/server/prof-b/offre";

export const metadata = titre("ia", "CoursIAAjout");
export const maxDuration = 120;

export default definirPage({ nom: "ia.CoursIAAjout", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, lire }) => (
  <PageIA
    qui={qui}
    ecran="CoursIAAjout"
    contenu={() =>
      lire(async (tx) => {
        const offre = await offreDe(tx, qui);
        // Quota gratuit atteint : « Mes cours » montre PrfLimite.
        if (limiteAtteinte(offre)) redirect(route("CoursIA"));
        const classes = await mesClasses(tx, qui);
        const vue = await moteur(tx, { userId: qui.userId, equipe: false }, { ajout: true }, classes[0]);
        return <CoursIA prof={prof(qui, classes)} vue={vue!} quota={quotaVue(offre)} gestes={GESTES_PROF} />;
      })
    }
  />
));
