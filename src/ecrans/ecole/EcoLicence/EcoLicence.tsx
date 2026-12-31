"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { calculerLicence, detaillerTaxes, ecrireCents, ecrireNombre, ecrireTaxe, ELEVES_MAX, type Province } from "@/ecrans/site/licence";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { recevoirFacture } from "@/server/actions/ecole";
import { Aller, Bouton, Carte, Champ, Colonnes, CoqueEspace, EntetePage, Etiquette, Formulaire, Ligne, Rang, Texte, Titre, TitreDetail } from "@/ui";
import { TONS, type CadreEcole, type StatutFacture } from "../types";
import css from "./EcoLicence.module.css";

export interface DonneesLicence extends CadreEcole {
  province: Province;
  eleves: number;
  licence: { fin: string; etat: "active" | "bientot" | "finie" } | null;
  /** Le site n'a pas encore de paiement par carte. La facture et le virement restent possibles. */
  bientot?: boolean;
  factures: { numero: string; date: string; statut: StatutFacture }[];
}

export function EcoLicence({ utilisateur, province, eleves, licence, bientot, factures }: DonneesLicence) {
  const t = useTranslations("ecole.EcoLicence");
  const message = useMessage();
  const [saisie, setSaisie] = useState(String(eleves));
  const { envoyer, enCours, reponse, donnees } = useEnvoi(recevoirFacture);
  const n = /^\d{1,6}$/.test(saisie.trim()) ? Number(saisie) : 0;
  const bon = n >= 1 && n <= ELEVES_MAX;
  const prix = calculerLicence(bon ? n : 0, province);
  return (
    <CoqueEspace espace="ecole" actif="EcoLicence" utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("renouveler")}</Titre>
            <Formulaire onSubmit={soumettre(envoyer)} className={commun.form} noValidate>
              <Champ etiquette={t("nombre")} name="eleves" inputMode="numeric" autoComplete="off" maxLength={6} value={saisie} onChange={(e) => setSaisie(e.target.value)} erreur={bon ? undefined : t("nombreFaux", { max: ecrireNombre(ELEVES_MAX) })} />
              <div>
                <Ligne premiere droite={ecrireCents(prix.sousTotal)}>
                  {t("eleves", { nombre: ecrireNombre(bon ? n : 0) })}
                </Ligne>
                {detaillerTaxes(prix.sousTotal, province).map((x) => (
                  <Ligne key={x.nom} droite={ecrireCents(x.cents)}>
                    {ecrireTaxe(x)}
                  </Ligne>
                ))}
                <Ligne droite={<strong className={css.total}>{ecrireCents(prix.total)}</strong>}>
                  <TitreDetail titre={t("total")} />
                </Ligne>
              </div>
              <Rang>
                <Bouton type="submit" name="moyen" value="facture" variante="y" grand enCours={enCours} disabled={!bon}>
                  {t("facture")}
                </Bouton>
                {bientot ? null : (
                  <Bouton type="submit" name="moyen" value="carte" variante="s" grand disabled={!bon || enCours}>
                    {t("carte")}
                  </Bouton>
                )}
              </Rang>
              <Souci>
                {donnees?.etat === "adresse"
                  ? t.rich("adresse", { lien: (x) => <Aller href={route("EcoCompte")}>{x}</Aller> })
                  : donnees?.etat === "en_cours"
                    ? t("enCours")
                    : donnees?.etat === "deja_payee"
                      ? t("dejaPayee")
                      : message(reponse)}
              </Souci>
            </Formulaire>
          </Carte>
        }
        etroite={
          <>
            <Carte>
              <Titre niveau={2}>{t("actuelle")}</Titre>
              <Texte taille={16}>{licence ? t(licence.etat === "finie" ? "depuis" : "jusqua", { fin: licence.fin }) : t("aucune")}</Texte>
              {licence ? <Etiquette ton={licence.etat === "active" ? "reussite" : licence.etat === "bientot" ? "attente" : "alerte"}>{t(licence.etat)}</Etiquette> : null}
              <Texte taille={16}>{t("acces")}</Texte>
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("factures")}</Titre>
              {factures.length ? (
                <div>
                  {factures.map((f, i) => (
                    <Ligne key={f.numero} premiere={i === 0} droite={<Etiquette ton={TONS[f.statut]}>{t(`statut.${f.statut}`)}</Etiquette>}>
                      <Aller href={route("EcoFacture", { numero: f.numero })} className={css.facture}>
                        <TitreDetail titre={f.numero} detail={f.date} />
                      </Aller>
                    </Ligne>
                  ))}
                </div>
              ) : (
                <Texte taille={16}>{t("sansFacture")}</Texte>
              )}
            </Carte>
          </>
        }
      />
    </CoqueEspace>
  );
}
