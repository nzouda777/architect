import { notFound } from "next/navigation";
import { PageProfB } from "@/ecrans/prof-b/Page";
import { PrfLimite } from "@/ecrans/prof-b/PrfLimite/PrfLimite";
import { ecrireCents } from "@/ecrans/site/licence";
import { jourMoisIso } from "@/i18n/dates-prof";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { maintenant } from "@/server/horloge";
import { mesClasses, prof } from "@/server/prof-a/commun";
import { limiteAtteinte, lireOffre, PRIX_PRO_CENTS } from "@/server/prof-b/offre";

export const metadata = titre("prof-b", "PrfLimite");

/**
 * PrfLimite est un état de « Mes cours » (docs/ecrans.md). Quand l'agent ia construit CoursIA sur cette route,
 * il garde cette condition et remplace `notFound()` par son écran.
 */
export default definirPage({ nom: "prof.PrfLimite", acces: { genre: "adulte", espace: "enseignant" } }, async ({ qui, lire }) => {
  const offre = await lire((tx) => lireOffre(tx, qui, maintenant()));
  if (!limiteAtteinte(offre)) notFound();
  return (
    <PageProfB
      qui={qui}
      ecran="PrfLimite"
      actif="CoursIA"
      contenu={() => lire(async (tx) => <PrfLimite prof={prof(qui, await mesClasses(tx, qui))} vue={{ jeux: offre.jeux.utilises, repart: jourMoisIso(offre.repart), prix: ecrireCents(PRIX_PRO_CENTS), jeuxPro: offre.jeuxPro }} />)}
    />
  );
});
