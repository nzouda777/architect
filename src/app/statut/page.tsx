import { SitStatut } from "@/ecrans/site/SitStatut/SitStatut";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";
import { definirPage } from "@/server/acces/cadre";
import { lireStatut } from "@/server/site/statut";

export const generateMetadata = () => metaSite("SitStatut", route("SitStatut"));

export default definirPage({ nom: "site.SitStatut", acces: { genre: "public", raison: "État du service, sans donnée personnelle" }, entretien: "État du service" }, async () => (
  <TextesSite>
    <SitStatut statut={await lireStatut()} />
  </TextesSite>
));
