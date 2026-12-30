import { AdmAnnonces } from "@/ecrans/admin/AdmAnnonces/AdmAnnonces";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireAnnonces } from "@/server/admin/annonces";
import { cadreAdmin } from "@/server/admin/commun";

export const metadata = titre("admin", "AdmAnnonces");

export default definirPage({ nom: "admin.AdmAnnonces", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmAnnonces } }, ({ qui, lire }) => (
  <PageAdmin>{lire((tx) => lireAnnonces(tx)).then((d) => <AdmAnnonces {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
