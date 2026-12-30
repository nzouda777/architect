import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, CarteCentree, Rang, RondIcone, Texte, Titre } from "@/ui";

/** Écran sans maquette : accord ou invitation déjà utilisés, ou expirés. Composants de CptExpire. */
export function DemandeFermee({ genre }: { genre: "accord" | "invitation" }) {
  const ta = useTranslations("cpt.AccordFini");
  const ti = useTranslations("cpt.CptInvitation");
  const accord = genre === "accord";
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="horloge" ton="attente" />
      </Rang>
      <Titre>{accord ? ta("titre") : ti("morteTitre")}</Titre>
      <Texte taille={18}>{accord ? ta("texte") : ti("morteTexte")}</Texte>
      <BoutonLien variante="y" grand bloc href={route("CptConnexion")}>
        {accord ? ta("famille") : ti("connexion")}
      </BoutonLien>
    </CarteCentree>
  );
}
