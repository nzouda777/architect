import { EtatSuppr } from "@/ecrans/sys/EtatSuppr/EtatSuppr";
import { ACCUEILS, CHEMINS } from "@/server/acces/chemins";
import { abonnementActif } from "@/server/acces/compte";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("sys", "EtatSuppr");

export default definirPage({ nom: "sys.EtatSuppr", acces: { genre: "connecte" } }, async ({ qui, lire }) => (
  <Textes lots={["sys", "cpt"]}>
    <EtatSuppr abonnement={await lire((tx) => abonnementActif(tx, qui))} retour={qui.espaces[0] ? ACCUEILS[qui.espaces[0]] : CHEMINS.choixEspace} />
  </Textes>
));
