import { CptExpire } from "@/ecrans/cpt/CptExpire/CptExpire";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptExpire");

export default definirPage({ nom: "cpt.CptExpire", acces: { genre: "public", raison: "Aucune donnée" }, entretien: "Un lien mort doit pouvoir être redemandé" }, () => (
  <Textes lots={["cpt"]}>
    <CptExpire />
  </Textes>
));
