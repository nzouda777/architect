import { notFound } from "next/navigation";
import { EssaiJeu } from "@/ecrans/site/EssaiJeu/EssaiJeu";
import { cheminEssai, jeuDuCatalogue } from "@/ecrans/site/SitJeux/jeux";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaPublique } from "@/i18n/referencement";
import { messages } from "@/messages";

type Props = { params: Promise<{ jeu: string }> };
const trouver = async ({ params }: Props) => jeuDuCatalogue((await params).jeu) ?? notFound();

export async function generateMetadata(props: Props) {
  const { cle, essai } = await trouver(props);
  const { nom } = messages.site.SitJeux.jeux[cle];
  // Une page d'attente n'a rien à montrer dans un moteur de recherche.
  return { ...metaPublique({ titre: nom, description: messages.site.EssaiJeu.description.replace("{jeu}", nom), chemin: cheminEssai(cle) }), ...(essai ? {} : { robots: { index: false } }) };
}

export default async function PageEssai(props: Props) {
  const { cle } = await trouver(props);
  return (
    <TextesSite jeux>
      <EssaiJeu jeu={cle} />
    </TextesSite>
  );
}
