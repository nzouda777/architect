import { ChoixEspace } from "@/ecrans/cpt/ChoixEspace/ChoixEspace";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "ChoixEspace");

export default definirPage({ nom: "cpt.ChoixEspace", acces: { genre: "connecte" } }, ({ qui }) => (
  <Textes lots={["cpt"]}>
    <ChoixEspace espaces={[...qui.espaces, ...(qui.roles.length ? (["equipe"] as const) : [])]} />
  </Textes>
));
