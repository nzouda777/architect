import { AdmRelecture } from "@/ecrans/admin/AdmRelecture/AdmRelecture";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lireRelecture } from "@/server/admin/contenus";

export const metadata = titre("admin", "AdmRelecture");

export default definirPage({ nom: "admin.AdmRelecture", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmRelecture }, ligne: { champ: "id", droit: existe.contenu } }, ({ qui, params, lire }) => (
  <PageAdmin>{lire((tx) => lireRelecture(tx, qui, params.id!)).then((d) => <AdmRelecture {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
