import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { ARTICLES } from "@/ecrans/site/SitAide/articles";
import { CATALOGUE, cheminEssai } from "@/ecrans/site/SitJeux/jeux";
import { adressePublique } from "@/i18n/referencement";
import { DOCUMENTS, route } from "@/routes";

const PAGES = ["Accueil", "Fonctionnalites", "Tarifs", "SitJeux", "SitEnseignants", "SitFamilles", "SitEcoles", "EcoDevis", "Inscription", "APropos", "Contact", "SitAide", "SitStatut"] as const;

/** Les pages publiques, et elles seules. Aucune date : nous n'en inventons pas. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  return [
    ...PAGES.map((e) => route(e)),
    ...CATALOGUE.flatMap((j) => (j.essai ? [cheminEssai(j.cle)] : [])),
    ...ARTICLES.map((article) => route("SitArticle", { article })),
    ...DOCUMENTS.map((document) => route("Legal", { document })),
  ].map((chemin) => ({ url: adressePublique(chemin) }));
}
