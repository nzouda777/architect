import { PagePay } from "@/ecrans/pay/PagePay";
import { PrfAbonnement } from "@/ecrans/pay/PrfAbonnement/PrfAbonnement";
import { jourMoisIso } from "@/i18n/dates-prof";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { deMois, lireAbonnement } from "@/server/paiement/lectures";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { lireOffre } from "@/server/prof-b/offre";

export const metadata = titre("pay", "PrfAbonnement");

export default definirPage({ nom: "pay.PrfAbonnement", acces: { genre: "adulte", espace: "enseignant" } }, ({ qui, recherche, lire }) => (
  <PagePay>
    {lire(async (tx) => {
      const o = await lireOffre(tx, qui, new Date());
      return (
        <PrfAbonnement
          cadre={{ espace: "enseignant", ...prof(qui, await mesClasses(tx, qui)) }}
          vue={await lireAbonnement(tx, qui, "pro", new Date())}
          usage={{ faits: o.jeux.utilises, max: o.jeux.max, deMois: deMois(o.periode), repart: jourMoisIso(o.repart) }}
          ecole={o.genre === "ecole"}
          carteChangee={recherche.carte === "ok"}
        />
      );
    })}
  </PagePay>
));
