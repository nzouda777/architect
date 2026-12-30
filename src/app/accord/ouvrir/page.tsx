import { OuvrirAccord } from "@/ecrans/cpt/Ouvertures";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptAccord");

export default definirPage({ nom: "cpt.OuvrirAccord", acces: { genre: "public", raison: "Le jeton reste dans le navigateur : ouvrir cette page ne consomme rien" } }, () => (
  <Textes lots={["cpt"]}>
    <OuvrirAccord />
  </Textes>
));
