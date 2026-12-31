import { redirect } from "next/navigation";
import { EcoPaye } from "@/ecrans/ecole/EcoPaye/EcoPaye";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { Suivi } from "@/ecrans/pay/Suivi";
import { titre } from "@/i18n/titre";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { cadreEcole, ecoleCourante } from "@/server/ecole/lectures";
import { lirePayee } from "@/server/ecole/licences";
import { retourLicence } from "@/server/paiement/retour";

export const metadata = titre("ecole", "EcoPaye");

/** Montre ce que la base sait. Ouvrir cette page n'ouvre aucune licence. */
export default definirPage({ nom: "ecole.EcoPaye", acces: { genre: "adulte", espace: "ecole" } }, async ({ qui, recherche, lire }) => {
  const ecole = await lire((tx) => ecoleCourante(tx, qui));
  const r = await retourLicence(ecole.id, recherche.session);
  if (r.etat === "carte") redirect(route("EcoCarte"));
  if (r.etat === "attente") return <PageEcole paiement>{Promise.resolve(<Suivi session={recherche.session!} offre="licence" />)}</PageEcole>;
  const p = r.etat === "ok" ? await lire((tx) => lirePayee(tx, qui, r.facture)) : null;
  if (!p) redirect(route("EcoLicence"));
  return <PageEcole>{Promise.resolve(<EcoPaye {...cadreEcole(qui)} {...p} />)}</PageEcole>;
});
