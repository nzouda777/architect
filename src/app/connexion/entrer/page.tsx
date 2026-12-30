import { Entrer } from "@/ecrans/cpt/Entrer/Entrer";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "Entrer");

export default definirPage({ nom: "cpt.Entrer", acces: { genre: "public", raison: "Le jeton reste dans le navigateur : ouvrir cette page ne consomme rien" } }, () => (
  <Textes lots={["cpt"]}>
    <Entrer />
  </Textes>
));
