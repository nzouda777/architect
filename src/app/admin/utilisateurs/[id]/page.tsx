import { AdmFiche } from "@/ecrans/admin/AdmFiche/AdmFiche";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lireFiche } from "@/server/admin/comptes";

export const metadata = titre("admin", "AdmFiche");

export default definirPage({ nom: "admin.AdmFiche", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmFiche }, ligne: { champ: "id", droit: existe.compte } }, ({ qui, params, lire }) => (
  <PageAdmin>{lire((tx) => lireFiche(tx, qui, params.id!)).then((d) => <AdmFiche {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
