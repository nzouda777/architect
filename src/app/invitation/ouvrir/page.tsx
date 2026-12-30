import { OuvrirInvitation } from "@/ecrans/cpt/Ouvertures";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptInvitation");

export default definirPage({ nom: "cpt.OuvrirInvitation", acces: { genre: "public", raison: "Le jeton reste dans le navigateur : ouvrir cette page ne consomme rien" } }, () => (
  <Textes lots={["cpt"]}>
    <OuvrirInvitation />
  </Textes>
));
