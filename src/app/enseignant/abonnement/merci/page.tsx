import { redirect } from "next/navigation";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { PayOk } from "@/ecrans/pay/PayOk/PayOk";
import { Suivi } from "@/ecrans/pay/Suivi";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireDernier } from "@/server/paiement/lectures";
import { retourPaiement } from "@/server/paiement/retour";

export const metadata = titre("pay", "ProOk");

/** Montre ce que la base sait. Ouvrir cette page ne donne aucun droit. */
export default definirPage({ nom: "pay.ProOk", acces: { genre: "adulte", espace: "enseignant" } }, async ({ qui, recherche, lire }) => {
  const etat = await retourPaiement(qui.userId, recherche.session, "pro");
  if (etat === "carte") redirect(route("ProPaiement"));
  if (etat === "attente") return <PagePay>{Promise.resolve(<Suivi session={recherche.session!} offre="pro" />)}</PagePay>;
  const d = await lire(async (tx) => ({ paiement: await lireDernier(tx, qui, "pro", new Date()), enfants: { prenom: "", nombre: 0 } }));
  if (!d.paiement) redirect(route("PrfAbonnement"));
  return <PagePay>{Promise.resolve(<PayOk offre="pro" paiement={d.paiement} enfants={d.enfants} courriel={COURRIELS_PRETS} />)}</PagePay>;
});
