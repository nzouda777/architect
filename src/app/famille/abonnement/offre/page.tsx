import { AboOffre } from "@/ecrans/pay/AboOffre/AboOffre";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { prixAffiches } from "@/server/paiement/lectures";

export const metadata = titre("pay", "AboOffre");

export default definirPage({ nom: "pay.AboOffre", acces: { genre: "adulte", espace: "famille" } }, () => <PagePay>{Promise.resolve(<AboOffre prix={prixAffiches("famille")} />)}</PagePay>);
