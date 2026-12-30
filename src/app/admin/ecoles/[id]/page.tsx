import { AdmEcole } from "@/ecrans/admin/AdmEcole/AdmEcole";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lireEcole } from "@/server/admin/ecoles";

export const metadata = titre("admin", "AdmEcole");

export default definirPage({ nom: "admin.AdmEcole", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmEcole }, ligne: { champ: "id", droit: existe.ecole } }, ({ qui, params, lire }) => (
  <PageAdmin>{lire((tx) => lireEcole(tx, qui, params.id!)).then((d) => <AdmEcole {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
