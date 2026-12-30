"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { demanderCourriel } from "@/server/actions/cpt";
import { Bouton, Carte, Champ, Formulaire, Note, Rang, Texte, Titre } from "@/ui";
import { Souci } from "../Commun";
import form from "../commun.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Le courriel de connexion, quand l'écran n'a pas déjà ce champ (EcoCompte montre celui de la facturation). */
export function ChangerCourriel({ espace, courriel: actuel }: { espace: "enseignant" | "famille" | "ecole"; courriel: string }) {
  const t = useTranslations("cpt.Courriel");
  const message = useMessage();
  const [courriel, setCourriel] = useState(actuel);
  const { envoyer, enCours, reponse, donnees: d } = useEnvoi(demanderCourriel);
  const faux = d?.etat === "refus" ? t(d.raison === "invalide" ? "faux" : d.raison) : reponse?.etat === "invalide" ? t("faux") : undefined;
  return (
    <Carte marge={28}>
      <Titre niveau={2}>{t("votre")}</Titre>
      <Texte taille={16}>{t("aide")}</Texte>
      <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
        <input type="hidden" name="espace" value={espace} />
        <Champ etiquette={t("champ")} type="email" name="courriel" autoComplete="email" maxLength={254} value={courriel} onChange={(e) => setCourriel(e.target.value)} erreur={faux} />
        <Rang>
          <Bouton type="submit" variante="s" enCours={enCours}>
            {t("changer")}
          </Bouton>
        </Rang>
        {d?.etat === "confirmer" || d?.etat === "pareil" ? (
          <Note icone="enveloppe" annonce>
            {d.etat === "confirmer" ? t("demande", { adresse: d.adresse }) : t("pareil")}
          </Note>
        ) : null}
        <Souci>{faux ? null : message(reponse)}</Souci>
      </Formulaire>
    </Carte>
  );
}
