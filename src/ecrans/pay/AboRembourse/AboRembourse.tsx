"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { demanderRemboursement } from "@/server/actions/pay";
import { Bouton, Carte, EntetePage, Formulaire, Lien, Liste, Note, ZoneTexte } from "@/ui";
import { CoqueAbo, type CadreAbo } from "../Coque";
import css from "./AboRembourse.module.css";

const RAISONS = ["change_avis", "double_paiement", "panne", "autre"] as const;

export function AboRembourse({ cadre, paiements }: { cadre: CadreAbo; paiements: { id: string; date: string; montant: string }[] }) {
  const t = useTranslations("pay.AboRembourse");
  const c = useTranslations("pay.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(demanderRemboursement);
  const [facture, setFacture] = useState(paiements[0]?.id ?? "");
  const [raison, setRaison] = useState<(typeof RAISONS)[number]>("change_avis");
  const [detail, setDetail] = useState("");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={route("AboGestion")}>{c("retour")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <div className={css.bloc}>
        <Carte marge={28}>
          {paiements.length ? (
            <Formulaire onSubmit={soumettre(envoyer)} className={form.form}>
              <Liste etiquette={t("paiement")} name="facture" value={facture} onChange={(e) => setFacture(e.target.value)}>
                {paiements.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t("ligne", { date: p.date, montant: p.montant })}
                  </option>
                ))}
              </Liste>
              <Liste etiquette={t("raison")} name="raison" value={raison} onChange={(e) => setRaison(e.target.value as typeof raison)}>
                {RAISONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`raisons.${r}`)}
                  </option>
                ))}
              </Liste>
              <ZoneTexte etiquette={t("detail")} name="detail" maxLength={500} autoComplete="off" value={detail} onChange={(e) => setDetail(e.target.value)} />
              <Note icone="horloge">{t("delai")}</Note>
              <Souci>{donnees ? t("rendu") : message(reponse)}</Souci>
              <Bouton type="submit" grand enCours={enCours}>
                {t("envoyer")}
              </Bouton>
            </Formulaire>
          ) : (
            <Note icone="horloge">{t("aucun")}</Note>
          )}
        </Carte>
      </div>
    </CoqueAbo>
  );
}
