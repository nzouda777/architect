import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { Reglages } from "@/ecrans/ia/MoteurIA/Reglages";
import { PageMoteur } from "@/ecrans/ia/PageMoteur";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { reglerMoteur } from "@/server/actions/ia";
import { lignesGardees } from "@/server/ia/administration";
import { lireRegles } from "@/server/ia/budget";

export const metadata = titre("ia", "AdminIAReglages");

export default definirPage({ nom: "admin.AdminIAReglages", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminIAReglages } }, ({ qui, lire }) => (
  <PageMoteur
    qui={qui}
    actif="reglages"
    lire={lire}
    contenu={async (tx) => <Reglages depart={await lireRegles(tx)} qualite={await lignesGardees(tx)} regler={reglerMoteur} />}
  />
));
