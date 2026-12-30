import { AdmScores } from "@/ecrans/admin/AdmScores/AdmScores";
import { PageAdmin } from "@/ecrans/admin/PageAdmin";
import { ROLES_PAR_ECRAN } from "@/ecrans/admin/roles";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreAdmin, existe } from "@/server/admin/commun";
import { lireScores } from "@/server/admin/tournois";

export const metadata = titre("admin", "AdmScores");

export default definirPage({ nom: "admin.AdmScores", acces: { genre: "equipe", roles: ROLES_PAR_ECRAN.AdmScores }, ligne: { champ: "id", droit: existe.tournoi } }, ({ qui, params, lire }) => (
  <PageAdmin>{lire((tx) => lireScores(tx, params.id!)).then((d) => <AdmScores {...cadreAdmin(qui)} {...d} />)}</PageAdmin>
));
