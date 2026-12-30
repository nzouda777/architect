import { SitEnseignants } from "@/ecrans/site/SitEnseignants/SitEnseignants";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("SitEnseignants", route("SitEnseignants"));

export default function PageSitEnseignants() {
  return (
    <TextesSite>
      <SitEnseignants />
    </TextesSite>
  );
}
