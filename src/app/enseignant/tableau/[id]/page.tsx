import { notFound } from "next/navigation";
import { PrfDirect } from "@/ecrans/prof-a/PrfDirect/PrfDirect";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { chargerTableau, partieOuverte } from "@/server/prof-a/tableau";

export const metadata = titre("prof-a", "PrfDirect");

/** Projeté devant la classe : ni menu, ni nom d'élève. `id` : une partie commencée, un défi ou un jeu. */
export default definirPage({ nom: "prof.PrfDirect", acces: { genre: "adulte", espace: "enseignant" }, ligne: { champ: "id", droit: partieOuverte } }, async ({ qui, params, lire }) => {
  const partie = await lire((tx) => chargerTableau(tx, qui, params.id ?? ""));
  if (!partie) notFound();
  return (
    <Textes lots={["prof-a", "cpt"]}>
      <PrfDirect partie={partie} />
    </Textes>
  );
});
