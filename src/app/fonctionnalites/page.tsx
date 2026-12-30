import { Fonctionnalites } from "@/ecrans/site/Fonctionnalites/Fonctionnalites";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("Fonctionnalites", route("Fonctionnalites"));

export default function PageFonctionnalites() {
  return (
    <TextesSite jeux>
      <Fonctionnalites />
    </TextesSite>
  );
}
