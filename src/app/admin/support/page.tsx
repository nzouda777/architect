import { AdmSupport } from "@/ecrans/admin/AdmSupport/AdmSupport";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin } from "@/server/admin/commun";
import { lireSupport } from "@/server/admin/support";

export const metadata = titre("admin", "AdmSupport");

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** `?demande=` : un identifiant, jamais un nom ni un courriel. */
export default definirPage({ nom: "admin.AdmSupport", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmSupport } }, ({ qui, recherche, lire }) => {
  const demande = typeof recherche.demande === "string" && UUID.test(recherche.demande) ? recherche.demande : undefined;
  return <PageAdmin>{lire((tx) => lireSupport(tx, demande, recherche.closes === "1")).then((d) => <AdmSupport {...cadreAdmin(qui)} {...d} />)}</PageAdmin>;
});
