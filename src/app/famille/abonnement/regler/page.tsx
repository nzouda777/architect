import { redirect } from "next/navigation";
import { AboEchec } from "@/ecrans/pay/AboEchec/AboEchec";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { cadrePour, donneesRetard, encaisser } from "@/server/paiement/pages";
import { retourCarte } from "@/server/paiement/retour";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("pay", "AboEchec");

export default definirPage({ nom: "pay.AboEchec", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, recherche, lire }) => {
  if (await sansStripe()) redirect(route("AboGestion"));
  const fin = await retourCarte(qui.userId, recherche.session);
  if (fin === "payee") redirect(route("AboRegle"));
  const { r, cadre } = await lire(async (tx) => ({ r: await donneesRetard(tx, qui), cadre: await cadrePour(tx, qui) }));
  if (!r) redirect(route("AboGestion"));
  return <PagePay>{Promise.resolve(<AboEchec cadre={cadre} {...r} encaisse={await encaisser()} refus={fin === "refus"} />)}</PagePay>;
});
