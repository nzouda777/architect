import { notFound } from "next/navigation";
import { estArticle } from "@/ecrans/site/SitAide/articles";
import { SitArticle } from "@/ecrans/site/SitArticle/SitArticle";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { adressePublique, DonneesStructurees, metaPublique } from "@/i18n/referencement";
import { messages } from "@/messages";
import { route } from "@/routes";

type Props = { params: Promise<{ article: string }> };
const trouver = async ({ params }: Props) => {
  const { article } = await params;
  return estArticle(article) ? article : notFound();
};

export async function generateMetadata(props: Props) {
  const article = await trouver(props);
  const { titre, intro } = messages.site.articles[article];
  return metaPublique({ titre, description: intro, chemin: route("SitArticle", { article }) });
}

export default async function PageArticle(props: Props) {
  const article = await trouver(props);
  const etapes = [
    { nom: messages.site.SitAide.ongletTitre, chemin: route("SitAide") },
    { nom: messages.site.articles[article].titre, chemin: route("SitArticle", { article }) },
  ];
  return (
    <TextesSite ecrans={["SitArticle"]} formulaire>
      <DonneesStructurees donnees={{ "@type": "BreadcrumbList", itemListElement: etapes.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.nom, item: adressePublique(e.chemin) })) }} />
      <SitArticle article={article} />
    </TextesSite>
  );
}
