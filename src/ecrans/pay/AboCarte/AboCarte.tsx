"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { Bouton, BoutonLien, Carte, EntetePage, Lien, Note, Rang } from "@/ui";
import { Caisse, type Encaisse } from "../Caisse/Caisse";
import { CoqueAbo, offreDuCadre, type CadreAbo } from "../Coque";
import { useSessionCarte } from "../useSessionCarte";
import css from "./AboCarte.module.css";

/** AboCarte et PrfCarte. `des` nul : l'abonnement est arrêté, aucun paiement n'est prévu. */
export function AboCarte({ cadre, des, encaisse }: { cadre: CadreAbo; des: string | null; encaisse: Encaisse }) {
  const t = useTranslations("pay.AboCarte");
  const c = useTranslations("pay.commun");
  const message = useMessage();
  const offre = offreDuCadre(cadre);
  const { reponse, secret, souci } = useSessionCarte(encaisse, offre, "carte");
  const [refus, setRefus] = useState(false);
  const gestion = route(offre === "pro" ? "PrfAbonnement" : "AboGestion");
  const ici = route(offre === "pro" ? "PrfCarte" : "AboCarte");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={gestion}>{c("retour")}</Lien>} titre={t("titre")} sousTitre={des ? t("sousTitre", { date: des }) : t("sousTitreArret")} />
      <div className={css.bloc}>
        <Carte marge={28}>
          <Souci>{refus ? t("refus") : souci ? c(souci) : message(reponse)}</Souci>
          <Caisse encaisse={encaisse} exemple="vide" secret={secret} attente={souci ? null : t("attente")} total={null} onRefus={() => setRefus(true)} vers={(s) => `${ici}?session=${s}`}>
            {({ payer, pret }) => (
              <Rang>
                <Bouton
                  grand
                  disabled={!pret}
                  onClick={() => {
                    setRefus(false);
                    payer();
                  }}
                >
                  {t("enregistrer")}
                </Bouton>
                <BoutonLien variante="s" grand href={gestion}>
                  {t("annuler")}
                </BoutonLien>
              </Rang>
            )}
          </Caisse>
        </Carte>
      </div>
      {offre === "famille" ? <Note icone="bouclier">{t("banque")}</Note> : null}
    </CoqueAbo>
  );
}
