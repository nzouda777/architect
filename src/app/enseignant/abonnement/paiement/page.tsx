import { redirect } from "next/navigation";
import { AboChanger } from "@/ecrans/pay/AboChanger/AboChanger";
import { AboPaiement } from "@/ecrans/pay/AboPaiement/AboPaiement";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { ouvertDe, prixAffiches } from "@/server/paiement/lectures";
import { sansStripe } from "@/server/paiement/passerelle";
import { apercuVu, cadrePour, donneesPaiement, encaisser } from "@/server/paiement/pages";

export const metadata = titre("pay", "ProPaiement");

/** S'abonner à l'offre Pro. Déjà abonné au mois : la même adresse propose de passer à l'année. */
export default definirPage({ nom: "pay.ProPaiement", acces: { genre: "adulte", espace: "enseignant" } }, async ({ qui, recherche, lire }) => {
  const { a, cadre, d } = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "pro", new Date()), cadre: await cadrePour(tx, qui), d: await donneesPaiement(tx, qui) }));
  if (a && (await sansStripe())) redirect(route("PrfAbonnement"));
  if (a) return <PagePay>{Promise.resolve(<AboChanger cadre={cadre} prix={prixAffiches("pro")} apercu={a.arret || a.echec ? "arret" : await apercuVu(qui)} rappel={COURRIELS_PRETS} />)}</PagePay>;
  return <PagePay>{Promise.resolve(<AboPaiement {...d} rythme={recherche.rythme === "an" ? "an" : "mois"} encaisse={await encaisser()} />)}</PagePay>;
});
