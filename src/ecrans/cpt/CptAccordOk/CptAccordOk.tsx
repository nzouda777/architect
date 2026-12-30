"use client";

import { useTranslations } from "next-intl";
import { ouvrirEspace } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Rang, RondIcone, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

export function CptAccordOk({ prenom, classe }: { prenom: string; classe: string | null }) {
  const t = useTranslations("cpt.CptAccordOk");
  const message = useMessage();
  const espace = useEnvoi(ouvrirEspace);
  const profils = useEnvoi(ouvrirEspace);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="coche" ton="reussite" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{classe ? t("texteClasse", { prenom, classe }) : t("texte", { prenom })}</Texte>
      <Texte taille={17} gris>
        {t("changer")}
      </Texte>
      <form action={espace.envoyer} className={commun.form}>
        <input type="hidden" name="but" value="espace" />
        <Bouton type="submit" variante="y" grand bloc enCours={espace.enCours}>
          {t("ouvrir")}
        </Bouton>
      </form>
      <form action={profils.envoyer} className={commun.form}>
        <input type="hidden" name="but" value="profils" />
        <Bouton type="submit" variante="s" bloc enCours={profils.enCours}>
          {t("entrer", { prenom })}
        </Bouton>
      </form>
      <Souci>{message(espace.reponse) ?? message(profils.reponse)}</Souci>
    </CarteCentree>
  );
}
