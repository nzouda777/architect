import { AdmEquipe } from "@/ecrans/admin/AdmEquipe/AdmEquipe";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin } from "@/server/admin/commun";
import { lireEquipe } from "@/server/admin/equipe";

export const metadata = titre("admin", "AdmEquipe");

export default definirPage({ nom: "admin.AdmEquipe", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmEquipe } }, ({ qui, lire }) => (
  <PageAdmin>{lire((tx) => lireEquipe(tx, qui.userId)).then((d) => <AdmEquipe {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
