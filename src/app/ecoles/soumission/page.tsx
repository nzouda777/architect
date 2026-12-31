import { EcoDevis } from "@/ecrans/site/EcoDevis/EcoDevis";
import { ELEVES_MAX } from "@/ecrans/site/licence";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { documentsPrets } from "@/server/site/soumission";

export const generateMetadata = () => metaSite("EcoDevis", route("EcoDevis"));

/** `?eleves=300` : le nombre choisi dans l'estimateur des tarifs. */
export default definirPage({ nom: "site.EcoDevis", acces: { genre: "public", raison: "Demande de soumission, sans identité" } }, async ({ recherche }) => {
  const { eleves } = recherche;
  const valable = typeof eleves === "string" && /^[1-9]\d{0,5}$/.test(eleves) && Number(eleves) <= ELEVES_MAX;
  return (
    <TextesSite ecrans={["EcoDevis"]} formulaire>
      <EcoDevis depart={valable ? { eleves } : undefined} pdf={documentsPrets()} />
    </TextesSite>
  );
});
