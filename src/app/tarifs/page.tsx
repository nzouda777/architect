import { Tarifs } from "@/ecrans/site/Tarifs/Tarifs";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("Tarifs", route("Tarifs"));

export default function PageTarifs() {
  return (
    <TextesSite ecrans={["Tarifs"]}>
      <Tarifs />
    </TextesSite>
  );
}
