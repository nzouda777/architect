import { AdmTournoi } from "@/ecrans/admin/AdmTournoi/AdmTournoi";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin } from "@/server/admin/commun";
import { formulaireTournoiPublic } from "@/server/admin/tournois";

export const metadata = titre("admin", "AdmTournoi");

export default definirPage({ nom: "admin.AdmTournoi", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmTournoi } }, ({ qui, lire }) => (
  <PageAdmin>{lire((tx) => formulaireTournoiPublic(tx)).then((d) => <AdmTournoi {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
