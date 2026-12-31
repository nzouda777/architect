import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EcoDevisOk } from "@/ecrans/site/EcoDevisOk/EcoDevisOk";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { messages } from "@/messages";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireSoumission } from "@/server/site/saisie";
import { documentsPrets, EXEMPLE_FACTURE } from "@/server/site/soumission";

export const metadata: Metadata = { title: messages.site.EcoDevisOk.ongletTitre, robots: { index: false, follow: false } };

export default definirPage({ nom: "site.EcoDevisOk", acces: { genre: "public", raison: "Confirmation d'une soumission, dans le navigateur qui l'a demandée" } }, async () => {
  const envoyee = await lireSoumission();
  if (!envoyee) redirect(route("EcoDevis"));
  return (
    <TextesSite>
      <EcoDevisOk {...envoyee} pdf={documentsPrets()} facture={documentsPrets() ? EXEMPLE_FACTURE : undefined} />
    </TextesSite>
  );
});
