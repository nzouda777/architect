"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { accorder, refuser } from "@/server/actions/cpt";
import { Aller, Bouton, CarteCentree, Champ, Interrupteur, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";
import css from "./CptAccord.module.css";

export type Portee = "compte" | "tournois" | "partage";
export const PORTEES = ["compte", "tournois", "partage"] as const;
/** Texte exact de la version signée, gardé en base : titre et détail. */
export type Points = Record<Portee, { titre: string; detail: string }>;

/** Rien n'est coché d'avance : seul un geste du parent donne un accord. */
export function CptAccord({ prenom, points, choix = { compte: false, tournois: false, partage: false }, signataire = "" }: { prenom: string; points: Points; choix?: Record<Portee, boolean>; signataire?: string }) {
  const t = useTranslations("cpt.CptAccord");
  const message = useMessage();
  const [etats, setEtats] = useState(choix);
  const [nom, setNom] = useState(signataire);
  const oui = useEnvoi(accorder);
  const non = useEnvoi(refuser);
  const signatureVide = oui.reponse?.etat === "invalide" && Boolean(oui.reponse.champs.signataire);
  return (
    <CarteCentree largeur={660}>
      <Titre>{t("titre", { prenom })}</Titre>
      <Texte taille={18}>{t("intro")}</Texte>
      <form action={oui.envoyer} className={commun.form} noValidate>
        {PORTEES.map((p) => (
          <Interrupteur key={p} nom={p} titre={points[p].titre} detail={points[p].detail} actif={etats[p]} onChange={(v) => setEtats({ ...etats, [p]: v })} />
        ))}
        <details className={css.duree}>
          <summary className={css.question}>{t("conserver")}</summary>
          <p className={css.reponse}>
            {t("conserverTexte")} <Aller href={route("Legal", { document: "confidentialite" })}>{t("politique")}</Aller>
          </p>
        </details>
        <Champ etiquette={t("signature")} name="signataire" autoComplete="name" maxLength={120} value={nom} onChange={(e) => setNom(e.target.value)} erreur={signatureVide ? t("signatureVide") : undefined} />
        <Souci>{oui.donnees?.etat === "compte_requis" ? t("compteRequis", { prenom }) : signatureVide ? null : message(oui.reponse)}</Souci>
        <Bouton type="submit" variante="y" grand bloc enCours={oui.enCours}>
          {t("donner")}
        </Bouton>
      </form>
      <form action={non.envoyer} className={commun.form}>
        <Bouton type="submit" variante="g" bloc enCours={non.enCours}>
          {t("refuser")}
        </Bouton>
      </form>
      <Souci>{message(non.reponse)}</Souci>
    </CarteCentree>
  );
}
