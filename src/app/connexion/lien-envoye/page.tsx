import { redirect } from "next/navigation";
import { CptLien } from "@/ecrans/cpt/CptLien/CptLien";
import { CHEMINS } from "@/server/acces/chemins";
import { consoleOuverte } from "@/server/courrier/console";
import { lireTemoinLien } from "@/server/acces/liens";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptLien");

export default definirPage({ nom: "cpt.CptLien", acces: { genre: "public", raison: "L'adresse vient du témoin de ce navigateur" }, entretien: "Suite de la demande de lien" }, ({ visite, recherche }) => {
  const courriel = lireTemoinLien(visite)?.courriel;
  if (!courriel) redirect(CHEMINS.connexion);
  return (
    <Textes lots={["cpt"]}>
      <CptLien courriel={courriel} console={consoleOuverte("lien", courriel)} renvoye={recherche.renvoye === "1"} />
    </Textes>
  );
});
