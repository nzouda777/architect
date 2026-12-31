import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { ouvrirFamille } from "@/server/actions/cpt";
import { BoutonLien, CarteCentree, Texte, Titre } from "@/ui";
import { FormAction } from "../FormAction";

/** Écran sans maquette : un parent connecté ouvre cet appareil à ses enfants. Ensuite, chacun touche son prénom et son image. */
export function OuvrirProfils() {
  const t = useTranslations("cpt.OuvrirProfils");
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <FormAction action={ouvrirFamille} variante="y" grand bloc>
        {t("ouvrir")}
      </FormAction>
      <BoutonLien variante="s" bloc href={route("FamAccueil")}>
        {t("retour")}
      </BoutonLien>
    </CarteCentree>
  );
}
