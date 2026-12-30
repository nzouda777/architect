import { AdmModele } from "@/ecrans/admin/AdmModele/AdmModele";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lireModele } from "@/server/admin/modeles";

export const metadata = titre("admin", "AdmModele");

/** L'adresse porte le nom court du modèle, par exemple « mots ». */
export default definirPage({ nom: "admin.AdmModele", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmModele }, ligne: { champ: "id", cle: "slug", droit: existe.modele } }, ({ qui, params, lire }) => (
  <PageAdmin>{lire((tx) => lireModele(tx, params.id!)).then((d) => <AdmModele {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
