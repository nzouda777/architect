import { SitFamilles } from "@/ecrans/site/SitFamilles/SitFamilles";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("SitFamilles", route("SitFamilles"));

export default function PageSitFamilles() {
  return (
    <TextesSite>
      <SitFamilles />
    </TextesSite>
  );
}
