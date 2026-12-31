import { redirect } from "next/navigation";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { PayOk } from "@/ecrans/pay/PayOk/PayOk";
import { Suivi } from "@/ecrans/pay/Suivi";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { enfantsDe, lireDernier } from "@/server/paiement/lectures";
import { retourPaiement } from "@/server/paiement/retour";

export const metadata = titre("pay", "PayOk");

/** Montre ce que la base sait. Ouvrir cette page ne donne aucun droit. */
export default definirPage({ nom: "pay.PayOk", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, recherche, lire }) => {
  const etat = await retourPaiement(qui.userId, recherche.session, "famille");
  if (etat === "carte") redirect(route("AboPaiement"));
  if (etat === "attente") return <PagePay>{Promise.resolve(<Suivi session={recherche.session!} offre="famille" />)}</PagePay>;
  const d = await lire(async (tx) => ({ paiement: await lireDernier(tx, qui, "famille", new Date()), enfants: await enfantsDe(tx, qui) }));
  if (!d.paiement) redirect(route("AboGestion"));
  return <PagePay>{Promise.resolve(<PayOk offre="famille" paiement={d.paiement} enfants={d.enfants} courriel={COURRIELS_PRETS} />)}</PagePay>;
});
