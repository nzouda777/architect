import { AdmPaiement } from "@/ecrans/admin/AdmPaiement/AdmPaiement";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lirePaiement } from "@/server/admin/paiements";

export const metadata = titre("admin", "AdmPaiement");

export default definirPage({ nom: "admin.AdmPaiement", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmPaiement }, ligne: { champ: "id", droit: existe.facture } }, ({ qui, params, lire }) => (
  <PageAdmin>{lire((tx) => lirePaiement(tx, qui, params.id!)).then((d) => <AdmPaiement {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
