import { AboGestion } from "@/ecrans/pay/AboGestion/AboGestion";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreFamille } from "@/server/fam/lectures";
import { enfantsDe, lireAbonnement } from "@/server/paiement/lectures";

export const metadata = titre("pay", "AboGestion");

export default definirPage({ nom: "pay.AboGestion", acces: { genre: "adulte", espace: "famille" } }, ({ qui, recherche, lire }) => (
  <PagePay>
    {lire(async (tx) => {
      const { utilisateur, enfant } = await cadreFamille(tx, qui);
      return <AboGestion cadre={{ espace: "famille", utilisateur, enfant }} enfants={await enfantsDe(tx, qui)} vue={await lireAbonnement(tx, qui, "famille", new Date())} carteChangee={recherche.carte === "ok"} />;
    })}
  </PagePay>
));
