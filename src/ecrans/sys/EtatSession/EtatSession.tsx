import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, CarteCentree, Rang, RondIcone, Texte, Titre } from "@/ui";

export function EtatSession() {
  const t = useTranslations("sys.EtatSession");
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="horloge" ton="attente" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <BoutonLien variante="y" grand bloc href={route("CptConnexion")}>
        {t("reconnecter")}
      </BoutonLien>
    </CarteCentree>
  );
}
