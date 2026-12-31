import { notFound } from "next/navigation";
import { AboRecu } from "@/ecrans/pay/AboRecu/AboRecu";
import { PagePay } from "@/ecrans/pay/PagePay";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireRecu } from "@/server/paiement/recus";

export const metadata = titre("pay", "AboRecu");

/** Le reçu d'une autre personne n'existe pas. */
export default definirPage({ nom: "pay.AboRecu", acces: { genre: "connecte" } }, async ({ qui, params, lire }) => {
  const recu = await lire((tx) => lireRecu(tx, qui, params.numero!));
  if (!recu) notFound();
  return <PagePay>{Promise.resolve(<AboRecu recu={recu} pdf={`${route("AboRecu", { numero: recu.numero })}/pdf`} />)}</PagePay>;
});
