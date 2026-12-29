import type { Metadata } from "next";
import { Accueil } from "@/ecrans/site/Accueil/Accueil";
import { Textes } from "@/i18n/Textes";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function PageAccueil() {
  return (
    <Textes lots={["site", "jeux"]}>
      <Accueil />
    </Textes>
  );
}
