import { CptInvitation } from "@/ecrans/cpt/CptInvitation/CptInvitation";
import { DemandeFermee } from "@/ecrans/cpt/DemandeFermee/DemandeFermee";
import { adulteCourant } from "@/server/acces/identite";
import { lireInvitation } from "@/server/acces/invitations";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptInvitation");

export default definirPage({ nom: "cpt.CptInvitation", acces: { genre: "public", raison: "Le jeton du témoin prouve l'adresse. Le mot dans l'adresse ne sert à rien" } }, async ({ visite }) => {
  const i = await lireInvitation(visite);
  const s = await adulteCourant();
  return <Textes lots={["cpt"]}>{i ? <CptInvitation {...i} nom={s.etat === "ouverte" ? s.adulte.nom : undefined} /> : <DemandeFermee genre="invitation" />}</Textes>;
});
