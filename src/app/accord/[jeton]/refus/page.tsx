import { redirect } from "next/navigation";
import { CptRefus } from "@/ecrans/cpt/CptRefus/CptRefus";
import { lireDemande } from "@/server/acces/accords";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptRefus");

export default definirPage({ nom: "cpt.CptRefus", acces: { genre: "public", raison: "Le jeton du témoin prouve l'adresse. Le mot dans l'adresse ne sert à rien" } }, async ({ visite }) => {
  const d = await lireDemande(visite);
  if (d && d.statut !== "refusee") redirect("/accord/demande");
  // Sans demande : l'enfant ajouté par son parent est déjà effacé.
  return (
    <Textes lots={["cpt"]}>
      <CptRefus prenom={d?.prenom ?? null} />
    </Textes>
  );
});
