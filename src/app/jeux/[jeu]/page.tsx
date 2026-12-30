import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EssaiJeu } from "@/ecrans/site/EssaiJeu/EssaiJeu";
import { cheminEssai, jeuDuCatalogue } from "@/ecrans/site/SitJeux/jeux";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaPublique } from "@/i18n/referencement";
import { messages } from "@/messages";
import { lireEssai } from "@/server/jeux/essai";

type Props = { params: Promise<{ jeu: string }> };
const trouver = async ({ params }: Props) => jeuDuCatalogue((await params).jeu) ?? notFound();

export async function generateMetadata(props: Props) {
  const { cle } = await trouver(props);
  const { nom } = messages.site.SitJeux.jeux[cle];
  return metaPublique({ titre: nom, description: messages.site.EssaiJeu.description.replace("{jeu}", nom), chemin: cheminEssai(cle) });
}

export default async function PageEssai(props: Props) {
  const { cle, essai } = await trouver(props);
  await connection();
  return (
    <TextesSite jeux>
      <EssaiJeu jeu={cle} contenu={await lireEssai(essai)} />
    </TextesSite>
  );
}
