import { redirect } from "next/navigation";
import { PagePay } from "@/ecrans/pay/PagePay";
import { AboRegle } from "@/ecrans/pay/Suite/Suites";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireDernier } from "@/server/paiement/lectures";
import { cadrePour } from "@/server/paiement/pages";

export const metadata = titre("pay", "AboRegle");

export default definirPage({ nom: "pay.AboRegle", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, lire }) => {
  const { d, cadre } = await lire(async (tx) => ({ d: await lireDernier(tx, qui, "famille", new Date()), cadre: await cadrePour(tx, qui) }));
  if (!d) redirect(route("AboGestion"));
  return <PagePay>{Promise.resolve(<AboRegle cadre={cadre} total={d.total} prochain={d.prochain} numero={d.numero} />)}</PagePay>;
});
