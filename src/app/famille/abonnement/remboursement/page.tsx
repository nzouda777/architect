import { AboRembourse } from "@/ecrans/pay/AboRembourse/AboRembourse";
import { PagePay } from "@/ecrans/pay/PagePay";
import { ecrireCents } from "@/ecrans/site/licence";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { jourAnnee, lireRemboursables } from "@/server/paiement/lectures";
import { cadrePour, dansSonEspace } from "@/server/paiement/pages";

export const metadata = titre("pay", "AboRembourse");

/** Ouverte à toute personne connectée : l'offre Pro aussi se rembourse sur demande, et elle n'a pas d'écran à elle dans les maquettes. */
export default definirPage({ nom: "pay.AboRembourse", acces: { genre: "connecte" } }, ({ qui, lire }) => (
  <PagePay>
    {lire(async (tx) => (
      <AboRembourse cadre={await cadrePour(tx, dansSonEspace(qui))} paiements={(await lireRemboursables(tx, qui)).map((p) => ({ id: p.id, date: jourAnnee(p.date), montant: ecrireCents(p.total) }))} />
    ))}
  </PagePay>
));
