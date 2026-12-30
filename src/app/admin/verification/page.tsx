import { CptActiver } from "@/ecrans/cpt/CptDouble/CptActiver";
import { CptDouble } from "@/ecrans/cpt/CptDouble/CptDouble";
import { CptSecours } from "@/ecrans/cpt/CptDouble/CptSecours";
import { cheminInterne } from "@/server/acces/chemins";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptDouble");

export default definirPage({ nom: "cpt.CptDouble", acces: { genre: "verification" } }, ({ qui, recherche }) => (
  <Textes lots={["cpt"]}>{!qui.doubleActive ? <CptActiver /> : recherche.secours === "1" ? <CptSecours /> : <CptDouble confirmer={recherche.confirmer === "1"} suite={cheminInterne(recherche.suite) ?? undefined} />}</Textes>
));
