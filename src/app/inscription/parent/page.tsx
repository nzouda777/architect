import { CptParent } from "@/ecrans/cpt/CptParent/CptParent";
import { Vous } from "@/ecrans/cpt/Vous/Vous";
import { adulteCourant } from "@/server/acces/identite";
import { maintenant } from "@/server/horloge";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { courrierPret } from "@/server/courrier";

export const metadata = titre("cpt", "CptParent");

export default definirPage({ nom: "cpt.CptParent", acces: { genre: "public", raison: "Étape « Vous » sans session, puis « Votre enfant » pour un parent connecté" } }, async () => {
  const s = await adulteCourant();
  const parent = s.etat === "ouverte" && s.adulte.espaces.includes("famille");
  const cetteAnnee = maintenant().getFullYear();
  return <Textes lots={["cpt"]}>{parent ? <CptParent annees={[1, 2, 3, 4, 5, 6]} naissances={Array.from({ length: 10 }, (_, i) => cetteAnnee - 5 - i)} /> : <Vous espace="famille" ouvert={courrierPret()} />}</Textes>;
});
