import { notFound } from "next/navigation";
import { Legal } from "@/ecrans/site/Legal/Legal";
import { TextesSite } from "@/ecrans/site/TextesSite";
import { metaPublique } from "@/i18n/referencement";
import { messages } from "@/messages";
import { DOCUMENTS, route } from "@/routes";

type Props = { params: Promise<{ document: string }> };
const trouver = async ({ params }: Props) => {
  const { document } = await params;
  return DOCUMENTS.find((d) => d === document) ?? notFound();
};

export async function generateMetadata(props: Props) {
  const document = await trouver(props);
  const { documents, description } = messages.site.Legal;
  const { titre } = documents[document];
  return metaPublique({ titre, description: description.replace("{document}", titre), chemin: route("Legal", { document }) });
}

export default async function PageLegal(props: Props) {
  return (
    <TextesSite>
      <Legal document={await trouver(props)} />
    </TextesSite>
  );
}
