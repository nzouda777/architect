"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { Bouton, Carte, EntetePage, Lien, Note, Texte, Titre } from "@/ui";
import { Caisse, type Encaisse } from "../Caisse/Caisse";
import { CoqueAbo, offreDuCadre, type CadreAbo } from "../Coque";
import { useSessionCarte } from "../useSessionCarte";
import css from "./AboEchec.module.css";

export interface RetardVu {
  total: string;
  carte: string | null;
  /** « de janvier », « d'avril ». */
  deMois: string;
  refuseLe: string;
  jusquAu: string;
  /** Le même jour, sans l'année. */
  jusquAuCourt: string;
  /** « le 1er, le 5 et le 12 février ». */
  essais: string | null;
}
/** AboEchec, et la même page pour l'offre Pro à l'adresse de PrfCarte. `refus` : la nouvelle carte n'est pas passée non plus. */
export function AboEchec({ cadre, retard: r, enfants, encaisse, refus: depart = false }: { cadre: CadreAbo; retard: RetardVu; enfants: { prenom: string; nombre: number }; encaisse: Encaisse; refus?: boolean }) {
  const t = useTranslations("pay.AboEchec");
  const c = useTranslations("pay.commun");
  const message = useMessage();
  const offre = offreDuCadre(cadre);
  const { reponse, secret, souci } = useSessionCarte(encaisse, offre, "regler");
  const [refus, setRefus] = useState(depart);
  const ici = route(offre === "pro" ? "PrfCarte" : "AboEchec");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={route(offre === "pro" ? "PrfAbonnement" : "AboGestion")}>{c("retour")}</Lien>} titre={t("titre", { deMois: r.deMois })} sousTitre={t("sousTitre", { date: r.jusquAu })} />
      <Note ton="alerte" icone="attention">
        <strong>{r.carte ? t("refusee", { fin: r.carte, date: r.refuseLe }) : t("refuseeSans", { date: r.refuseLe })}</strong>
        <br />
        {r.essais ? t("essais", { dates: r.essais }) : t("sansEssai")}
      </Note>
      <div className={css.bloc}>
        <Carte marge={28}>
          <Titre niveau={2}>{t("payerTitre", { total: r.total })}</Titre>
          <Souci>{refus ? t("refus", { date: r.jusquAu }) : souci ? c(souci) : message(reponse)}</Souci>
          <Caisse encaisse={encaisse} exemple="vide" secret={secret} attente={souci ? null : t("sansEssai")} total={r.total} onRefus={() => setRefus(true)} vers={(s) => `${ici}?session=${s}`}>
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
                {t("payer", { total: r.total })}
              </Bouton>
            )}
          </Caisse>
        </Carte>
      </div>
      <Carte>
        <Titre niveau={3}>{t("sinon")}</Titre>
        <Texte taille={16}>{offre === "pro" ? t("sinonPro", { date: r.jusquAuCourt }) : t("sinonFamille", { date: r.jusquAuCourt, ...enfants })}</Texte>
      </Carte>
    </CoqueAbo>
  );
}
