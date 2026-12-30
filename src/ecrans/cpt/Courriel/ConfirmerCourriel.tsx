"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { confirmerCourriel } from "@/server/actions/cpt";
import { Bouton, BoutonLien, Carte, EntetePage, Formulaire, Lien, Rang, Texte } from "@/ui";
import { Souci } from "../Commun";
import form from "../commun.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";
import css from "./Courriel.module.css";

/** Ouvre le lien reçu à la nouvelle adresse. Rien ne change avant « Confirmer » : un antivirus qui ouvre le lien ne consomme rien. */
export function ConfirmerCourriel({ espace }: { espace: "enseignant" | "famille" | "ecole" }) {
  const t = useTranslations("cpt.Courriel");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(confirmerCourriel);
  const [jeton, setJeton] = useState<string | null>(null);
  const lu = useRef(false);
  useEffect(() => {
    if (lu.current) return;
    lu.current = true;
    const venu = new URLSearchParams(window.location.hash.slice(1)).get("jeton") ?? "";
    window.history.replaceState(null, "", window.location.pathname);
    setJeton(venu);
  }, []);
  const etat = donnees?.etat ?? (jeton === "" ? "mort" : null);
  const page = (titre: string, texte: string, suite: ReactNode) => (
    <>
      <EntetePage retour={<Lien href={`/${espace}/compte`}>{t("retour")}</Lien>} titre={titre} />
      <div className={css.etroit}>
        <Carte>
          <Texte taille={16}>{texte}</Texte>
          {suite}
        </Carte>
      </div>
    </>
  );
  if (etat)
    return page(
      t(etat),
      donnees?.etat === "fait" ? t("faitTexte", { adresse: donnees.adresse }) : t(etat === "prise" ? "priseTexte" : "mortTexte"),
      <Rang>
        <BoutonLien href={`/${espace}/compte`}>{t("retour")}</BoutonLien>
      </Rang>,
    );
  return page(
    t("titre"),
    t("texte"),
    <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
      <input type="hidden" name="espace" value={espace} />
      <input type="hidden" name="jeton" value={jeton ?? ""} />
      <Rang>
        <Bouton type="submit" enCours={enCours} disabled={!jeton}>
          {t("confirmer")}
        </Bouton>
      </Rang>
      <Souci>{message(reponse)}</Souci>
    </Formulaire>,
  );
}
