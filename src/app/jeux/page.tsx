import { SitJeux } from "@/ecrans/site/SitJeux/SitJeux";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("SitJeux", route("SitJeux"));

export default function PageSitJeux() {
  return (
    <TextesSite ecrans={["SitJeux"]}>
      <SitJeux />
    </TextesSite>
  );
}
