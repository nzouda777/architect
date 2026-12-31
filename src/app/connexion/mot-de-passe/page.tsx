import { MotDePasse } from "@/ecrans/cpt/MotDePasse/MotDePasse";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "MotDePasse");

export default definirPage({ nom: "cpt.MotDePasse", acces: { genre: "connecte" } }, () => (
  <Textes lots={["cpt"]}>
    <MotDePasse />
  </Textes>
));
