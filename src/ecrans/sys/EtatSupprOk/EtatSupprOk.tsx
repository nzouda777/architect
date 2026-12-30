import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, CarteCentree, Rang, RondIcone, Texte, Titre } from "@/ui";

export function EtatSupprOk({ date }: { date: string }) {
  const t = useTranslations("sys.EtatSupprOk");
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="coche" ton="reussite" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte", { date })}</Texte>
      <BoutonLien grand bloc href={route("Accueil")}>
        {t("accueil")}
      </BoutonLien>
    </CarteCentree>
  );
}
