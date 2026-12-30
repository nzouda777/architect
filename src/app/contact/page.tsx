import { Contact } from "@/ecrans/site/Contact/Contact";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("Contact", route("Contact"));

export default function PageContact() {
  return (
    <TextesSite ecrans={["Contact"]} formulaire>
      <Contact />
    </TextesSite>
  );
}
