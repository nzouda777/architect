import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, CarteCentree, Texte, Titre } from "@/ui";

/** Provisoire, jusqu'à l'écran Sit404. La page 404 de Next.js ajoute un style en ligne que notre politique de sécurité refuse. */
export default function Introuvable() {
  const t = useTranslations("sys.Introuvable");
  return (
    <CarteCentree>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <BoutonLien variante="y" grand bloc href={route("Accueil")}>
        {t("accueil")}
      </BoutonLien>
    </CarteCentree>
  );
}
