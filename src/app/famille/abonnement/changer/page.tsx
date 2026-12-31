import { redirect } from "next/navigation";
import { AboChanger } from "@/ecrans/pay/AboChanger/AboChanger";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { ouvertDe, prixAffiches } from "@/server/paiement/lectures";
import { apercuVu, cadrePour } from "@/server/paiement/pages";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("pay", "AboChanger");

export default definirPage({ nom: "pay.AboChanger", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, lire }) => {
  if (await sansStripe()) redirect(route("AboGestion"));
  const { a, cadre } = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "famille", new Date()), cadre: await cadrePour(tx, qui) }));
  if (!a) redirect(route("AboOffre"));
  return <PagePay>{Promise.resolve(<AboChanger cadre={cadre} prix={prixAffiches("famille")} apercu={a.arret || a.echec ? "arret" : await apercuVu(qui)} rappel={COURRIELS_PRETS} />)}</PagePay>;
});
