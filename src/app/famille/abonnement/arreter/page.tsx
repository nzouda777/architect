import { redirect } from "next/navigation";
import { AboAnnuler } from "@/ecrans/pay/AboAnnuler/AboAnnuler";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { dernierJour, enfantsDe, ouvertDe } from "@/server/paiement/lectures";
import { cadrePour } from "@/server/paiement/pages";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("pay", "AboAnnuler");

export default definirPage({ nom: "pay.AboAnnuler", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, lire }) => {
  if (await sansStripe()) redirect(route("AboGestion"));
  const { a, cadre, enfants } = await lire(async (tx) => ({ a: await ouvertDe(tx, qui, "famille", new Date()), cadre: await cadrePour(tx, qui), enfants: await enfantsDe(tx, qui) }));
  if (!a?.fin) redirect(route("AboGestion"));
  if (a.arret) redirect(route("AboArrete"));
  return <PagePay>{Promise.resolve(<AboAnnuler cadre={cadre} jusquAu={a.echec ? null : dernierJour(a.fin)} enfants={enfants} />)}</PagePay>;
});
