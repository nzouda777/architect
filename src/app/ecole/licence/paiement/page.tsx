import { redirect } from "next/navigation";
import { EcoCarte } from "@/ecrans/ecole/EcoCarte/EcoCarte";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { cadreEcole } from "@/server/ecole/lectures";
import { lireAPayer } from "@/server/ecole/licences";
import { encaisser } from "@/server/paiement/pages";
import { sansStripe } from "@/server/paiement/passerelle";

export const metadata = titre("ecole", "EcoCarte");

/** Paie la facture ouverte de l'école. Sans facture à payer, retour à la licence. */
export default definirPage({ nom: "ecole.EcoCarte", acces: { genre: "adulte", espace: "ecole" } }, async ({ qui, lire }) => {
  if (await sansStripe()) redirect(route("EcoLicence"));
  const f = await lire((tx) => lireAPayer(tx, qui));
  if (!f) redirect(route("EcoLicence"));
  return <PageEcole paiement>{encaisser().then((encaisse) => <EcoCarte {...cadreEcole(qui)} {...f} encaisse={encaisse} />)}</PageEcole>;
});
