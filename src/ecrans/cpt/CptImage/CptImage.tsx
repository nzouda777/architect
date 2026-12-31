"use client";

import { useTranslations } from "next-intl";
import { toucher } from "@/server/actions/cpt";
import { route } from "@/routes";
import { BoutonLien, CarteCentree, Lien, Note, Portrait, Rang, Texte, Titre, type Personnage } from "@/ui";
import { cx } from "@/ui/cx";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi } from "../useEnvoi";
import css from "./CptImage.module.css";
import { DESSINS, NOMS_IMAGES } from "./images";

/** `choisir` : première image, ou nouvelle image après trois erreurs, avec la carte ou l'appareil de la famille. `ferme` : trois erreurs. */
export function CptImage({ prenom, personnage, mode = "toucher", retour = route("CptEleve") }: { prenom: string; personnage: Personnage; mode?: "toucher" | "choisir" | "ferme"; retour?: string }) {
  const t = useTranslations("cpt.CptImage");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(toucher);
  const ferme = mode === "ferme" || donnees?.etat === "ferme";
  const sansImage = donnees?.etat === "sans_image";
  return (
    <CarteCentree>
      <Rang>
        <Portrait taille={72} personnage={personnage} />
        <Titre>{t("bonjour", { prenom })}</Titre>
      </Rang>
      {ferme || sansImage ? (
        <>
          <Note ton="attente" icone="attention" annonce>
            {t(ferme ? "ferme" : "sansImage")}
          </Note>
          <BoutonLien variante="y" grand bloc href={`${route("CptEleve")}?carte=1`}>
            {t("carte")}
          </BoutonLien>
        </>
      ) : (
        <>
          <Texte taille={20}>{t(mode === "choisir" ? "choisis" : "touche")}</Texte>
          <Souci>{enCours ? null : donnees?.etat === "faux" ? t("faux", { restants: donnees.restants }) : reponse && reponse.etat !== "ok" ? t("erreur") : null}</Souci>
          <form action={envoyer} className={cx(commun.form)}>
            <div className={css.images}>
              {NOMS_IMAGES.map((nom) => (
                <button key={nom} type="submit" name="image" value={nom} aria-label={t(`images.${nom}`)} className={cx(css.image, css[nom])} disabled={enCours} aria-busy={enCours || undefined}>
                  <svg viewBox="0 0 60 60" width="62%" aria-hidden="true">
                    {DESSINS[nom]}
                  </svg>
                </button>
              ))}
            </div>
          </form>
        </>
      )}
      <Lien href={retour}>{t("pasMoi")}</Lien>
    </CarteCentree>
  );
}
