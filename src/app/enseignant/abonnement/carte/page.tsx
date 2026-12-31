import { redirect } from "next/navigation";
import { AboCarte } from "@/ecrans/pay/AboCarte/AboCarte";
import { AboEchec } from "@/ecrans/pay/AboEchec/AboEchec";
import { PagePay } from "@/ecrans/pay/PagePay";
import { jourMois } from "@/i18n/dates-prof";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { ouvertDe } from "@/server/paiement/lectures";
import { cadrePour, donneesRetard, encaisser } from "@/server/paiement/pages";
import { retourCarte } from "@/server/paiement/retour";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("pay", "PrfCarte");

/** Changer de carte. Quand un paiement de l'offre Pro n'est pas passé, la même page le règle. */
export default definirPage({ nom: "pay.PrfCarte", acces: { genre: "adulte", espace: "enseignant" } }, async ({ qui, recherche, lire }) => {
  if (await sansStripe()) redirect(route("PrfAbonnement"));
  const fin = await retourCarte(qui.userId, recherche.session);
  if (fin === "enregistree" || fin === "payee") redirect(`${route("PrfAbonnement")}?carte=ok`);
  const { a, cadre, r } = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "pro", new Date()), cadre: await cadrePour(tx, qui), r: await donneesRetard(tx, qui) }));
  if (!a?.fin) redirect(route("PrfAbonnement"));
  const encaisse = await encaisser();
  return <PagePay>{Promise.resolve(r ? <AboEchec cadre={cadre} {...r} encaisse={encaisse} refus={fin === "refus"} /> : <AboCarte cadre={cadre} des={a.arret ? null : jourMois(a.fin)} encaisse={encaisse} />)}</PagePay>;
});
