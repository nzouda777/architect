import { redirect } from "next/navigation";
import { AdmRembourse } from "@/ecrans/admin/AdmRembourse/AdmRembourse";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lireRembourse } from "@/server/admin/paiements";

export const metadata = titre("admin", "AdmRembourse");

/** Le dernier remboursement lancé sur ce paiement. Sans remboursement, retour au paiement. */
export default definirPage({ nom: "admin.AdmRembourse", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmRembourse }, ligne: { champ: "id", droit: existe.facture } }, async ({ qui, params, lire }) => {
  const d = await lire((tx) => lireRembourse(tx, params.id!));
  if (!d) redirect(route("AdmPaiement", { id: params.id! }));
  return <PageAdmin>{Promise.resolve(<AdmRembourse {...cadreAdmin(qui)} {...d} />)}</PageAdmin>;
});
