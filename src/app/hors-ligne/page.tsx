import type { Metadata } from "next";
import { HorsLigne } from "@/ecrans/eleve/ElvHors/HorsLigne";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";

export const metadata: Metadata = { ...titre("eleve", "ElvHors"), robots: { index: false, follow: false } };

/** La page que l'appareil garde pour jouer sans réseau. La même pour tout le monde : aucune session lue, aucun nom écrit. */
export default function PageHorsLigne() {
  return (
    <Textes lots={["eleve", "cpt", "jeux"]}>
      <HorsLigne />
    </Textes>
  );
}
