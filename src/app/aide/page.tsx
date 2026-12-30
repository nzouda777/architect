import { SitAide } from "@/ecrans/site/SitAide/SitAide";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("SitAide", route("SitAide"));

export default function PageSitAide() {
  return (
    <TextesSite ecrans={["SitAide"]}>
      <SitAide />
    </TextesSite>
  );
}
