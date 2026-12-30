import { EcoDevis } from "@/ecrans/site/EcoDevis/EcoDevis";
import { ELEVES_MAX } from "@/ecrans/site/licence";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaSite } from "@/i18n/referencement";
import { route } from "@/routes";

export const generateMetadata = () => metaSite("EcoDevis", route("EcoDevis"));

/** `?eleves=300` : le nombre choisi dans l'estimateur des tarifs. */
export default async function PageDevis({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { eleves } = await searchParams;
  const valable = typeof eleves === "string" && /^[1-9]\d{0,5}$/.test(eleves) && Number(eleves) <= ELEVES_MAX;
  return (
    <TextesSite ecrans={["EcoDevis"]} formulaire>
      <EcoDevis depart={valable ? { eleves } : undefined} />
    </TextesSite>
  );
}
