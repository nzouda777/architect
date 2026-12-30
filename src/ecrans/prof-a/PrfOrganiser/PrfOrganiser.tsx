"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { organiserAccueil } from "@/server/actions/prof-a";
import { Bouton, BoutonLien, Carte, EntetePage, Formulaire, Interrupteur, Lien, Rang } from "@/ui";
import { CoqueProf, type Prof } from "../commun";
import css from "./PrfOrganiser.module.css";

const BLOCS = ["aVoir", "defis", "classes", "planification", "nouveautes"] as const;
export type Blocs = Record<(typeof BLOCS)[number], boolean>;

export function PrfOrganiser({ prof, depart }: { prof: Prof; depart: Blocs }) {
  const t = useTranslations("prof-a.PrfOrganiser");
  const c = useTranslations("prof-a.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(organiserAccueil);
  const [blocs, setBlocs] = useState(depart);
  return (
    <CoqueProf prof={prof} actif="PrfAccueil">
      <EntetePage retour={<Lien href={route("PrfAccueil")}>{c("retourLAccueil")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <Formulaire noValidate onSubmit={soumettre(envoyer)} className={css.etroit}>
        <Carte ecart={4}>
          {BLOCS.map((b) => (
            <Interrupteur key={b} nom={b} titre={t(b)} detail={t(`${b}Detail`)} actif={blocs[b]} onChange={(oui) => setBlocs({ ...blocs, [b]: oui })} />
          ))}
          <Rang>
            <Bouton type="submit" grand enCours={enCours}>
              {t("enregistrer")}
            </Bouton>
            <BoutonLien variante="s" grand href={route("PrfAccueil")}>
              {c("annuler")}
            </BoutonLien>
          </Rang>
          <div className={commun.form}>
            <Souci>{message(reponse)}</Souci>
          </div>
        </Carte>
      </Formulaire>
    </CoqueProf>
  );
}
