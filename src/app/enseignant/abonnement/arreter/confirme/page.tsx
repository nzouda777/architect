import { redirect } from "next/navigation";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { PrfArrete } from "@/ecrans/pay/Suite/Suites";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { dernierJour, etaitAbonne, ouvertDe } from "@/server/paiement/lectures";
import { cadrePour } from "@/server/paiement/pages";

export const metadata = titre("pay", "PrfArrete");

export default definirPage({ nom: "pay.PrfArrete", acces: { genre: "adulte", espace: "enseignant" } }, async ({ qui, lire }) => {
  const d = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "pro", new Date()), avant: await etaitAbonne(tx, qui, "pro"), cadre: await cadrePour(tx, qui) }));
  if (d.a ? !d.a.arret : !d.avant) redirect(route("PrfAbonnement"));
  return <PagePay>{Promise.resolve(<PrfArrete cadre={d.cadre} jusquAu={d.a?.arret ? dernierJour(d.a.arret) : null} courriel={COURRIELS_PRETS} />)}</PagePay>;
});
