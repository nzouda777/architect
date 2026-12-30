import { notFound } from "next/navigation";
import { z } from "zod";
import { EcoInviter } from "@/ecrans/ecole/EcoInviter/EcoInviter";
import { PageEcole } from "@/ecrans/ecole/PageEcole";
import { titre } from "@/i18n/titre";
import { definirPage } from "@/server/acces/cadre";
import { cadreEcole, lireMembre } from "@/server/ecole/lectures";

export const metadata = titre("ecole", "EcoInviter");

/** `?membre=` : changer une personne de l'école, au lieu d'inviter. Elle est cherchée parmi celles de l'école seulement. */
export default definirPage({ nom: "ecole.EcoInviter", acces: { genre: "adulte", espace: "ecole" } }, async ({ qui, recherche, lire }) => {
  const id = z.uuid().safeParse(recherche.membre);
  const membre = id.success ? await lire((tx) => lireMembre(tx, qui, id.data)) : undefined;
  if (membre === null) notFound();
  return <PageEcole>{Promise.resolve(<EcoInviter {...cadreEcole(qui)} membre={membre} />)}</PageEcole>;
});
