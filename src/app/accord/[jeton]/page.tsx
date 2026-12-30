import { redirect } from "next/navigation";
import { CptAccord, type Points } from "@/ecrans/cpt/CptAccord/CptAccord";
import { DemandeFermee } from "@/ecrans/cpt/DemandeFermee/DemandeFermee";
import { lireDemande } from "@/server/acces/accords";
import { Textes } from "@/i18n/Textes";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";

export const metadata = titre("cpt", "CptAccord");
/** Le texte signé est une phrase gardée en base : « Titre. Détail ». Il s'affiche en entier, sans rien changer. */
const couper = (texte: string): Points["compte"] => {
  const i = texte.indexOf(". ");
  return i < 0 ? { titre: texte, detail: "" } : { titre: texte.slice(0, i), detail: texte.slice(i + 2) };
};

export default definirPage({ nom: "cpt.CptAccord", acces: { genre: "public", raison: "Le jeton du témoin prouve l'adresse. Le mot dans l'adresse ne sert à rien" } }, async ({ visite }) => {
  const d = await lireDemande(visite);
  if (d?.statut === "acceptee") redirect("/accord/demande/merci");
  if (d?.statut === "refusee") redirect("/accord/demande/refus");
  return <Textes lots={["cpt"]}>{d ? <CptAccord prenom={d.prenom} points={{ compte: couper(d.textes.compte), tournois: couper(d.textes.tournois), partage: couper(d.textes.partage) }} /> : <DemandeFermee genre="accord" />}</Textes>;
});
