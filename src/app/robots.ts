import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { adressePublique } from "@/i18n/referencement";

/** Les espaces demandent une connexion de toute façon : ceci évite seulement des visites inutiles. */
const PRIVES = ["/admin", "/api/", "/accord/", "/classe", "/compte/", "/connexion", "/ecole/", "/ecole$", "/eleve", "/enseignant/", "/enseignant$", "/factures/", "/famille/", "/famille$", "/invitation/", "/profils", "/ref/", "/ecoles/soumission/envoyee"];

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  return { rules: { userAgent: "*", allow: "/", disallow: PRIVES }, sitemap: adressePublique("/sitemap.xml") };
}
