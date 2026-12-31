import { redirect } from "next/navigation";
import { CptProfils } from "@/ecrans/cpt/CptProfils/CptProfils";
import { OuvrirProfils } from "@/ecrans/cpt/CptProfils/OuvrirProfils";
import { CHEMINS } from "@/server/acces/chemins";
import { profilsFamille } from "@/server/acces/eleves";
import { adulteCourant } from "@/server/acces/identite";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptProfils");

export default definirPage({ nom: "cpt.CptProfils", acces: { genre: "public", raison: "La liste vient de l'appareil ouvert par un parent" } }, async ({ visite }) => {
  const enfants = await profilsFamille(visite);
  if (!enfants.length) {
    const s = await adulteCourant();
    if (s.etat !== "ouverte" || !s.adulte.espaces.includes("famille")) redirect(CHEMINS.connexion);
    return (
      <Textes lots={["cpt"]}>
        <OuvrirProfils />
      </Textes>
    );
  }
  return (
    <Textes lots={["cpt"]}>
      <CptProfils enfants={enfants.map((e) => ({ id: e.id, prenom: e.prenom, annee: e.annee }))} />
    </Textes>
  );
});
