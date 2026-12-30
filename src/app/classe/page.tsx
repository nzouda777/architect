import { CptEleve } from "@/ecrans/cpt/CptEleve/CptEleve";
import { classeOuverte } from "@/server/acces/eleves";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptEleve");

export default definirPage({ nom: "cpt.CptEleve", acces: { genre: "public", raison: "Les prénoms ne sont lus qu'après un code valide" } }, async ({ visite, recherche }) => {
  const classe = await classeOuverte(visite);
  return (
    <Textes lots={["cpt"]}>
      <CptEleve code={classe?.code} eleves={classe?.eleves.map((e) => ({ id: e.id, nom: `${e.prenom} ${e.initiale}`.trim() }))} camera={recherche.carte === "1"} />
    </Textes>
  );
});
