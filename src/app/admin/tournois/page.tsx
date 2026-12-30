import { Admin } from "@/ecrans/admin/Admin/Admin";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin } from "@/server/admin/commun";
import { lireListe } from "@/server/admin/listes";

export const metadata = titre("admin", "AdminTournois");

export default definirPage({ nom: "admin.AdminTournois", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdminTournois } }, ({ qui, lire }) => (
  <PageAdmin>{lire((tx) => lireListe(tx, qui, "chal")).then((d) => <Admin {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
