import { notFound } from "next/navigation";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { GESTES_EQUIPE } from "@/ecrans/ia/actions";
import { MoteurIA } from "@/ecrans/ia/MoteurIA/MoteurIA";
import { PageMoteur } from "@/ecrans/ia/PageMoteur";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { moteur, unType } from "@/server/ia/lectures";
import { unId } from "@/server/prof-a/commun";

export const metadata = titre("ia", "AdminIA");
export const maxDuration = 120;

export default definirPage({ nom: "admin.AdminIA", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminIA } }, ({ qui, recherche, lire }) => (
  <PageMoteur
    qui={qui}
    actif="cours"
    lire={lire}
    contenu={async (tx) => {
      const vue = await moteur(tx, { userId: qui.userId, equipe: true }, { cours: unId(recherche.cours), jeu: unType(recherche.jeu) }, undefined);
      if (!vue) notFound();
      return <MoteurIA admin vue={vue} gestes={GESTES_EQUIPE} />;
    }}
  />
));
