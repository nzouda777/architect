import { redirect } from "next/navigation";
import { AboPaiement } from "@/ecrans/pay/AboPaiement/AboPaiement";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { ouvertDe } from "@/server/paiement/lectures";
import { donneesPaiement, encaisser } from "@/server/paiement/pages";

export const metadata = titre("pay", "AboPaiement");

export default definirPage({ nom: "pay.AboPaiement", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, recherche, lire }) => {
  const d = await lire(async (tx) => ((await ouvertDe(tx, qui, "famille", new Date())) ? null : donneesPaiement(tx, qui)));
  if (!d) redirect(route("AboGestion"));
  return <PagePay>{Promise.resolve(<AboPaiement {...d} rythme={recherche.rythme === "an" ? "an" : "mois"} encaisse={await encaisser()} />)}</PagePay>;
});
