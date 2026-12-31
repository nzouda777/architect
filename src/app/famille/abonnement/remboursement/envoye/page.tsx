import { redirect } from "next/navigation";
import { COURRIELS_PRETS } from "@/ecrans/pay/courriels";
import { PagePay } from "@/ecrans/pay/PagePay";
import { AboRembOk } from "@/ecrans/pay/Suite/Suites";
import { ecrireCents } from "@/ecrans/site/licence";
import { jourMois } from "@/i18n/dates-prof";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireDemande } from "@/server/paiement/lectures";
import { cadrePour, dansSonEspace } from "@/server/paiement/pages";

export const metadata = titre("pay", "AboRembOk");

export default definirPage({ nom: "pay.AboRembOk", acces: { genre: "connecte" } }, async ({ qui, lire }) => {
  const { d, cadre } = await lire(async (tx) => ({ d: await lireDemande(tx, qui), cadre: await cadrePour(tx, dansSonEspace(qui)) }));
  if (!d) redirect(route("AboRembourse"));
  return <PagePay>{Promise.resolve(<AboRembOk cadre={cadre} montant={ecrireCents(d.cents)} date={jourMois(d.paye)} etat={d.etat} reponse={d.reponse} courriel={COURRIELS_PRETS} />)}</PagePay>;
});
