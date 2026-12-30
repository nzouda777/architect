"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { verifierSecours } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Lien, Note, Rang, RondIcone, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : « Je n'ai plus mon téléphone ». */
export function CptSecours({ suite }: { suite?: string }) {
  const t = useTranslations("cpt.CptSecours");
  const message = useMessage();
  const [code, setCode] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(verifierSecours);
  const faux = donnees?.etat === "faux" || reponse?.etat === "invalide";
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      <form action={envoyer} className={commun.form}>
        {suite ? <input type="hidden" name="suite" value={suite} /> : null}
        <Champ etiquette={t("champ")} name="code" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} erreur={faux ? t("faux") : (message(reponse) ?? undefined)} />
        <Bouton type="submit" grand bloc enCours={enCours}>
          {t("ouvrir")}
        </Bouton>
      </form>
      <Lien href={`${route("CptDouble")}${suite ? `?suite=${encodeURIComponent(suite)}` : ""}`}>{t("retour")}</Lien>
      <Note icone="question">{t("plusRien")}</Note>
    </CarteCentree>
  );
}
