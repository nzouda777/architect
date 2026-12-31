import { notFound } from "next/navigation";
import { GESTES_PROF } from "@/ecrans/ia/actions";
import { CoursIA } from "@/ecrans/ia/CoursIA/CoursIA";
import { PageIA } from "@/ecrans/ia/PageIA";
import { PrfLimite } from "@/ecrans/prof-b/PrfLimite/PrfLimite";
import { ecrireCents } from "@/ecrans/site/licence";
import { jourMoisIso } from "@/i18n/dates-prof";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { offreDe, quotaVue } from "@/server/ia/acteur";
import { moteur, unType } from "@/server/ia/lectures";
import { choisir, mesClasses, prof, unId } from "@/server/prof-a/commun";
import { limiteAtteinte, PRIX_PRO_CENTS } from "@/server/prof-b/offre";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("ia", "CoursIA");
/** Les actions de cette page attendent parfois le modèle, après la réponse. */
export const maxDuration = 120;

/** Quota gratuit atteint : PrfLimite remplace la liste (docs/ecrans.md). Un cours déjà là reste ouvert par son adresse : ses jeux sont payés. */
export default definirPage({ nom: "ia.CoursIA", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PageIA
    qui={qui}
    ecran="CoursIA"
    contenu={() =>
      lire(async (tx) => {
        const classes = await mesClasses(tx, qui);
        const cours = unId(recherche.cours);
        const offre = await offreDe(tx, qui);
        const vue = await moteur(tx, { userId: qui.userId, equipe: false }, { cours, jeu: unType(recherche.jeu) }, choisir(classes, unId(recherche.classe)));
        if (!vue) notFound();
        if (!cours && limiteAtteinte(offre)) {
          const premier = vue.cartes[0]?.id;
          return <PrfLimite prof={prof(qui, classes)} vue={{ jeux: offre.jeux.utilises, repart: jourMoisIso(offre.repart), prix: ecrireCents(PRIX_PRO_CENTS), jeuxPro: offre.jeuxPro, bientot: await sansStripe(), cours: premier && `${route("CoursIA")}?cours=${premier}` }} />;
        }
        return <CoursIA prof={prof(qui, classes)} vue={vue} quota={quotaVue(offre)} gestes={GESTES_PROF} />;
      })
    }
  />
));
