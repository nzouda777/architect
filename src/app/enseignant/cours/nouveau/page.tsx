import { notFound, redirect } from "next/navigation";
import { GESTES_PROF } from "@/ecrans/ia/actions";
import { PageIA } from "@/ecrans/ia/PageIA";
import { StudioIA } from "@/ecrans/ia/StudioIA/StudioIA";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { offreDe } from "@/server/ia/acteur";
import { studioIA, unType } from "@/server/ia/lectures";
import { mesClasses, prof, unId } from "@/server/prof-a/commun";
import { limiteAtteinte } from "@/server/prof-b/offre";

export const metadata = titre("ia", "StudioIA");
export const maxDuration = 120;

/** StudioIA, IAJeux et IARelecture : la même page, l'étape est dans `#lecon`, `#jeux`, `#relecture`. */
export default definirPage({ nom: "ia.StudioIA", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageIA
    qui={qui}
    ecran="StudioIA"
    quoi="studio"
    contenu={() =>
      lire(async (tx) => {
        const cours = unId(recherche.cours);
        if (!cours && limiteAtteinte(await offreDe(tx, qui))) redirect(route("CoursIA"));
        const classes = await mesClasses(tx, qui);
        const vue = await studioIA(tx, { userId: qui.userId, equipe: false }, { cours, jeu: unType(recherche.jeu) }, classes);
        if (!vue) notFound();
        return <StudioIA prof={prof(qui, classes)} vue={vue} gestes={GESTES_PROF} />;
      })
    }
  />
));
