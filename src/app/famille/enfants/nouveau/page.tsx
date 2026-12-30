import { notFound } from "next/navigation";
import { FamEnfant } from "@/ecrans/fam/FamEnfant/FamEnfant";
import { PageFamille } from "@/ecrans/fam/PageFamille";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreFamille } from "@/server/fam/lectures";
import { PLACES } from "@/server/fam/offre";

export const metadata = titre("fam", "FamEnfant");
const ANNEES = [1, 2, 3, 4, 5, 6];

/** Ajouter un enfant. Avec `?enfant=`, corriger les renseignements d'un enfant déjà là. */
export default definirPage({ nom: "fam.FamEnfant", acces: { genre: "adulte", espace: "famille" } }, async ({ qui, recherche, lire }) => {
  const { enfants, ...cadre } = await lire((tx) => cadreFamille(tx, qui, recherche.enfant));
  const corriger = recherche.enfant ? enfants.find((e) => e.id === recherche.enfant) : undefined;
  if (recherche.enfant && !corriger) notFound();
  return <PageFamille>{Promise.resolve(<FamEnfant {...cadre} annees={ANNEES} places={{ prises: enfants.length, total: PLACES }} corriger={corriger} />)}</PageFamille>;
});
