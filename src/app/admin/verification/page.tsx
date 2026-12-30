import { CptActiver } from "@/ecrans/cpt/CptDouble/CptActiver";
import { CptDouble } from "@/ecrans/cpt/CptDouble/CptDouble";
import { CptSecours } from "@/ecrans/cpt/CptDouble/CptSecours";
import { cheminInterne } from "@/server/acces/chemins";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptDouble");

export default definirPage({ nom: "cpt.CptDouble", acces: { genre: "verification" } }, ({ qui, recherche }) => {
  const suite = cheminInterne(recherche.suite) ?? undefined;
  return <Textes lots={["cpt"]}>{!qui.doubleActive ? <CptActiver suite={suite} /> : recherche.secours === "1" ? <CptSecours suite={suite} /> : <CptDouble confirmer={recherche.confirmer === "1"} suite={suite} />}</Textes>;
});
