import { EtatSession } from "@/ecrans/sys/EtatSession/EtatSession";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("sys", "EtatSession");

export default definirPage({ nom: "sys.EtatSession", acces: { genre: "public", raison: "Aucune donnée" }, entretien: "Mène à la connexion" }, () => (
  <Textes lots={["sys"]}>
    <EtatSession />
  </Textes>
));
