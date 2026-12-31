import { Admin } from "@/ecrans/admin/Admin/Admin";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin } from "@/server/admin/commun";
import { reglagesManquants } from "@/server/admin/configuration";
import { lireAccueil } from "@/server/admin/accueil";

export const metadata = titre("admin", "Admin");

export default definirPage({ nom: "admin.Admin", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.Admin } }, ({ qui, lire }) => (
  <PageAdmin>{lire((tx) => lireAccueil(tx, qui)).then((d) => <Admin {...cadreAdmin(qui)} {...d} manques={reglagesManquants(qui)} />)}</PageAdmin>
));
