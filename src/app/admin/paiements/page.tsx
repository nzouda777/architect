import { Admin } from "@/ecrans/admin/Admin/Admin";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin } from "@/server/admin/commun";
import { lireListe } from "@/server/admin/listes";

export const metadata = titre("admin", "AdminPaiements");

export default definirPage({ nom: "admin.AdminPaiements", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminPaiements } }, ({ qui, lire }) => (
  <PageAdmin>{lire((tx) => lireListe(tx, qui, "pay")).then((d) => <Admin {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
