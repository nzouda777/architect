"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { Caisse, type Encaisse } from "@/ecrans/pay/Caisse/Caisse";
import { route } from "@/routes";
import { preparerLicence } from "@/server/actions/pay-ecole";
import { Bouton, Carte, CoqueEspace, EntetePage, Lien } from "@/ui";
import type { CadreEcole } from "../types";
import css from "./EcoCarte.module.css";

export interface DonneesCarte extends CadreEcole {
  eleves: number;
  total: string;
  du: string;
  au: string;
  encaisse: Encaisse;
}
type Reponse = Awaited<ReturnType<typeof preparerLicence>>;

export function EcoCarte({ utilisateur, eleves, total, du, au, encaisse }: DonneesCarte) {
  const t = useTranslations("ecole.EcoCarte");
  const message = useMessage();
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [refus, setRefus] = useState(false);
  const actif = encaisse !== null && encaisse.genre !== "ferme";
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    void preparerLicence({}).then((r) => {
      if (vivant) setReponse(r);
    });
    return () => {
      vivant = false;
    };
  }, [actif]);
  const d = reponse?.etat === "ok" ? reponse.donnees : null;
  const souci = encaisse?.genre === "ferme" ? t("ferme") : d && d.etat !== "prete" ? t(d.etat) : message(reponse);
  return (
    <CoqueEspace espace="ecole" actif="EcoLicence" utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route("EcoLicence")}>{t("retour")}</Lien>} titre={t("titre", { total })} sousTitre={t("sousTitre", { eleves: t("eleves", { nombre: eleves }), du, au })} />
      <div className={css.bloc}>
        <Carte marge={28}>
          <Souci>{refus ? t("refus") : souci}</Souci>
          <Caisse encaisse={encaisse} exemple="vide" secret={d?.etat === "prete" ? d.secret : null} attente={souci ? null : t("preparation")} total={total} onRefus={() => setRefus(true)} vers={(s) => `${route("EcoPaye")}?session=${s}`}>
            {({ payer, pret }) => (
              <Bouton
                variante="y"
                grand
                bloc
                disabled={!pret}
                onClick={() => {
                  setRefus(false);
                  payer();
                }}
              >
                {t("payer", { total })}
              </Bouton>
            )}
          </Caisse>
        </Carte>
      </div>
    </CoqueEspace>
  );
}
