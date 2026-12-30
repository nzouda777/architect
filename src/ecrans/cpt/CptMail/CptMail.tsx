"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { corrigerCourriel } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Lien, Note, Texte, Titre } from "@/ui";
import css from "../commun.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";

export function CptMail({ courriel, domaine, raison = "temporaire" }: { courriel: string; domaine: string; raison?: "temporaire" | "sansServeur" }) {
  const t = useTranslations("cpt.CptMail");
  const message = useMessage();
  const [valeur, setValeur] = useState(courriel);
  const { envoyer, enCours, reponse } = useEnvoi(corrigerCourriel);
  return (
    <CarteCentree>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <form action={envoyer} className={css.form} noValidate>
        <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="email" value={valeur} onChange={(e) => setValeur(e.target.value)} erreur={message(reponse) ?? undefined} />
        <Note ton="alerte" icone="attention">
          <strong>{t(raison, { domaine })}</strong> {t("essayez")}
        </Note>
        <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
          {t("continuer")}
        </Bouton>
      </form>
      <Lien href={route("Contact")}>{t("erreur")}</Lien>
    </CarteCentree>
  );
}
