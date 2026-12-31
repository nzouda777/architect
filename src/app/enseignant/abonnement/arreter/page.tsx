import { redirect } from "next/navigation";
import { PrfArret } from "@/ecrans/pay/AboAnnuler/AboAnnuler";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { dernierJour, ouvertDe } from "@/server/paiement/lectures";
import { cadrePour } from "@/server/paiement/pages";
import { quotasJeux } from "@/server/prof-b/offre";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("pay", "PrfArret");

export default definirPage({ nom: "pay.PrfArret", acces: { genre: "adulte", espace: "enseignant" } }, async ({ qui, lire }) => {
  if (await sansStripe()) redirect(route("PrfAbonnement"));
  const { a, cadre, quota } = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "pro", new Date()), cadre: await cadrePour(tx, qui), quota: await quotasJeux(tx) }));
  if (!a?.fin) redirect(route("PrfAbonnement"));
  if (a.arret) redirect(route("PrfArrete"));
  return <PagePay>{Promise.resolve(<PrfArret cadre={cadre} jusquAu={a.echec ? null : dernierJour(a.fin)} quota={quota} />)}</PagePay>;
});
