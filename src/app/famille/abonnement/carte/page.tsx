import { redirect } from "next/navigation";
import { AboCarte } from "@/ecrans/pay/AboCarte/AboCarte";
import { PagePay } from "@/ecrans/pay/PagePay";
import { jourMois } from "@/i18n/dates-prof";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { ouvertDe } from "@/server/paiement/lectures";
import { cadrePour, encaisser } from "@/server/paiement/pages";
import { retourCarte } from "@/server/paiement/retour";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("pay", "AboCarte");

export default definirPage({ nom: "pay.AboCarte", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, recherche, lire }) => {
  if (await sansStripe()) redirect(route("AboGestion"));
  const fin = await retourCarte(qui.userId, recherche.session);
  if (fin === "enregistree" || fin === "payee") redirect(`${route("AboGestion")}?carte=ok`);
  const { a, cadre } = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "famille", new Date()), cadre: await cadrePour(tx, qui) }));
  if (!a?.fin) redirect(route("AboGestion"));
  if (a.echec) redirect(route("AboEchec"));
  return <PagePay>{Promise.resolve(<AboCarte cadre={cadre} des={a.arret ? null : jourMois(a.fin)} encaisse={await encaisser()} />)}</PagePay>;
});
