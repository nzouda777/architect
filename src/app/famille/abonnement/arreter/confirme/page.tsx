import { redirect } from "next/navigation";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { AboArrete } from "@/ecrans/pay/Suite/Suites";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { dernierJour, enfantsDe, etaitAbonne, ouvertDe } from "@/server/paiement/lectures";
import { cadrePour } from "@/server/paiement/pages";

export const metadata = titre("pay", "AboArrete");

/** Ne dit « c'est arrêté » que si la base le sait. */
export default definirPage({ nom: "pay.AboArrete", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, lire }) => {
  const d = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "famille", new Date()), avant: await etaitAbonne(tx, qui, "famille"), cadre: await cadrePour(tx, qui), enfants: await enfantsDe(tx, qui) }));
  if (d.a ? !d.a.arret : !d.avant) redirect(route("AboGestion"));
  return <PagePay>{Promise.resolve(<AboArrete cadre={d.cadre} jusquAu={d.a?.arret ? dernierJour(d.a.arret) : null} enfants={d.enfants} courriel={COURRIELS_PRETS} />)}</PagePay>;
});
