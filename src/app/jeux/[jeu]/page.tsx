import { notFound } from "next/navigation";
import { EssaiJeu } from "@/ecrans/site/EssaiJeu/EssaiJeu";
import { cheminEssai, jeuDuCatalogue } from "@/ecrans/site/SitJeux/jeux";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaPublique } from "@/i18n/referencement";
import { messages } from "@/messages";
import { definirPage } from "@/server/acces/cadre";
import { lireEssai } from "@/server/jeux/essai";

export async function generateMetadata({ params }: { params: Promise<{ jeu: string }> }) {
  const { cle } = jeuDuCatalogue((await params).jeu) ?? notFound();
  const { nom } = messages.site.SitJeux.jeux[cle];
  return metaPublique({ titre: nom, description: messages.site.EssaiJeu.description.replace("{jeu}", nom), chemin: cheminEssai(cle) });
}

/** Rien d'autre que le contenu public et l'état du modèle n'est lu : ni session, ni élève. */
export default definirPage({ nom: "jeux.Essai", acces: { genre: "public", raison: "Essai d'un jeu avec un exemple, sans compte et sans rien écrire" }, sansBase: "Le contenu est dans le code. La base dit seulement si l'équipe a fermé ce jeu" }, async ({ params }) => {
  const x = jeuDuCatalogue(params.jeu ?? "");
  if (!x) notFound();
  return (
    <TextesSite jeux>
      <EssaiJeu jeu={x.cle} contenu={await lireEssai(x.essai)} />
    </TextesSite>
  );
});
