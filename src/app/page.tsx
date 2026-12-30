import { Accueil } from "@/ecrans/site/Accueil/Accueil";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { adressePublique, DonneesStructurees, metaPublique } from "@/i18n/referencement";
import { messages } from "@/messages";
import { route } from "@/routes";

const { nom, description } = messages.commun.app;
export const generateMetadata = () => metaPublique({ description, chemin: route("Accueil") });

export default function PageAccueil() {
  const url = adressePublique("/");
  return (
    <TextesSite ecrans={["Accueil"]} jeux>
      <DonneesStructurees
        donnees={{
          "@graph": [
            { "@type": "Organization", "@id": `${url}#organisation`, name: nom, url, description },
            { "@type": "WebSite", name: nom, url, inLanguage: "fr-CA", publisher: { "@id": `${url}#organisation` } },
          ],
        }}
      />
      <Accueil />
    </TextesSite>
  );
}
