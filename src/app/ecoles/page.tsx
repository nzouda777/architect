import { SitEcoles } from "@/ecrans/site/SitEcoles/SitEcoles";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("SitEcoles", route("SitEcoles"));

export default function PageSitEcoles() {
  return (
    <TextesSite>
      <SitEcoles />
    </TextesSite>
  );
}
