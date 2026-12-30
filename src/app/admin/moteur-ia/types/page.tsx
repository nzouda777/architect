import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { TypesJeux } from "@/ecrans/ia/MoteurIA/TypesJeux";
import { PageMoteur } from "@/ecrans/ia/PageMoteur";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { offrirTypeJeu } from "@/server/actions/ia";
import { typesOfferts } from "@/server/ia/administration";

export const metadata = titre("ia", "AdminIATypes");

export default definirPage({ nom: "admin.AdminIATypes", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminIATypes } }, ({ qui, lire }) => (
  <PageMoteur
    qui={qui}
    actif="modeles"
    lire={lire}
    contenu={async (tx) => <TypesJeux offerts={await typesOfferts(tx)} offrir={offrirTypeJeu} />}
  />
));
