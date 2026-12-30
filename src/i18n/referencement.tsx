import type { Metadata } from "next";
import { headers } from "next/headers";
import { messages } from "@/messages";
import { reglages } from "@/server/securite/env";

// Ce que lisent les moteurs de recherche. Rien d'inventé : ni avis, ni note, ni nombre d'élèves.

export const adressePublique = (chemin: string): string => new URL(chemin, reglages().APP_URL).toString();

export function metaPublique({ titre, description, chemin }: { titre?: string; description: string; chemin: string }): Metadata {
  const nom = messages.commun.app.nom;
  const adresse = adressePublique(chemin);
  return { metadataBase: new URL(reglages().APP_URL), ...(titre ? { title: titre } : {}), description, alternates: { canonical: adresse }, openGraph: { type: "website", locale: "fr_CA", siteName: nom, title: titre ?? nom, description, url: adresse } };
}

type EcranDecrit = { [K in keyof typeof messages.site]: (typeof messages.site)[K] extends { ongletTitre: string; description: string } ? K : never }[keyof typeof messages.site];
/** Titre et description d'un écran du site, lus dans ses messages. */
export const metaSite = (ecran: EcranDecrit, chemin: string): Metadata => metaPublique({ titre: messages.site[ecran].ongletTitre, description: messages.site[ecran].description, chemin });

/** Données structurées. Un « < » est écrit autrement : aucun texte ne peut fermer la balise. */
export async function DonneesStructurees({ donnees }: { donnees: Record<string, unknown> }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...donnees }).replaceAll("<", "\\u003c") }} />;
}
