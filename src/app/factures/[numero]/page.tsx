import { notFound } from "next/navigation";
import { EcoFacture } from "@/ecrans/ecole/EcoFacture/EcoFacture";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { lireFacture } from "@/server/ecole/licences";

export const metadata = titre("ecole", "EcoFacture");

/** La facture d'une autre école répond comme une facture qui n'existe pas. */
export default definirPage({ nom: "ecole.EcoFacture", acces: { genre: "adulte", espace: "ecole" } }, async ({ qui, params, lire }) => {
  const f = await lire((tx) => lireFacture(tx, qui, params.numero ?? ""));
  if (!f) notFound();
  return <PageEcole>{Promise.resolve(<EcoFacture {...f} />)}</PageEcole>;
});
