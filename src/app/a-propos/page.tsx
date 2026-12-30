import { APropos } from "@/ecrans/site/APropos/APropos";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("APropos", route("APropos"));

export default function PageAPropos() {
  return (
    <TextesSite jeux>
      <APropos />
    </TextesSite>
  );
}
