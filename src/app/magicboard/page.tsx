import { redirect } from "next/navigation";
import { CptEquipe } from "@/ecrans/cpt/CptEquipe/CptEquipe";
import { CHEMINS } from "@/server/acces/chemins";
import { adulteCourant } from "@/server/acces/identite";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptEquipe");

export default definirPage({ nom: "cpt.CptEquipe", acces: { genre: "public", raison: "Porte d'entrée de l'équipe. L'adresse n'est pas un secret : le mot de passe et le code protègent" }, entretien: "L'équipe entre par ici" }, async () => {
  const s = await adulteCourant();
  // Déjà entré : pas de second mot de passe. `/admin` refait tous ses contrôles.
  if (s.etat === "ouverte" && s.adulte.roles.length) redirect(CHEMINS.admin);
  return (
    <Textes lots={["cpt"]}>
      <CptEquipe />
    </Textes>
  );
});
