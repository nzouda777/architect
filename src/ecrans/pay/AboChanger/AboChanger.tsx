"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { annuel } from "@/server/actions/pay";
import { Bouton, BoutonLien, Carte, ChoixCartes, EntetePage, Lien, Ligne, Note, Texte, Titre, TitreDetail } from "@/ui";
import { CoqueAbo, offreDuCadre, type CadreAbo } from "../Coque";
import type { Rythme } from "../prix";
import css from "./AboChanger.module.css";

export interface ApercuVu {
  sousTotal: string;
  credit: string;
  taxes: { nom: string | null; montant: string }[];
  total: string;
  /** Le total montré, renvoyé tel quel : s'il a changé, rien n'est pris. */
  cents: number;
  fin4: string | null;
  prochain: string;
}
/** AboChanger, et la même page pour l'offre Pro. `apercu` : `deja` à l'année, ou `arret` quand le changement n'est pas possible maintenant. */
export function AboChanger({ cadre, prix, apercu, rappel, exemple }: { cadre: CadreAbo; prix: { mois: string; an: string; parMois: string }; apercu: ApercuVu | "deja" | "arret" | "absent"; rappel: boolean; exemple?: boolean }) {
  const t = useTranslations("pay.AboChanger");
  const c = useTranslations("pay.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(annuel);
  const offre = offreDuCadre(cadre);
  const nom = c(`offres.${offre}`);
  // La maquette montre l'année déjà choisie. Sur la vraie page, l'offre actuelle l'est : la personne choisit elle-même.
  const [choix, setChoix] = useState<Rythme>(exemple ? "an" : "mois");
  const refus = donnees && "etat" in donnees ? donnees.etat : null;
  const gestion = route(offre === "pro" ? "PrfAbonnement" : "AboGestion");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={gestion}>{c("retour")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      {typeof apercu === "string" ? (
        <Note ton={apercu === "deja" ? "reussite" : "attente"} icone={apercu === "deja" ? "coche" : undefined}>
          {apercu === "deja" ? t("dejaAn") : apercu === "arret" ? t("arret") : c("absent")}
        </Note>
      ) : (
        <>
          <ChoixCartes
            min={280}
            etiquette={t("offre")}
            options={[
              { valeur: "mois", texte: t("mois", { offre: nom }), detail: t("moisDetail", { prix: prix.mois }) },
              { valeur: "an", texte: t("an", { offre: nom }), detail: t("anDetail", { prix: prix.an, parMois: prix.parMois }) },
            ]}
            valeur={choix}
            onChange={setChoix}
          />
          {choix === "an" ? (
            <Carte>
              <Titre niveau={2}>{t("change")}</Titre>
              <div>
                <Ligne premiere droite={apercu.sousTotal}>
                  {t("unAn", { offre: nom })}
                </Ligne>
                <Ligne droite={apercu.credit}>{t("rendu")}</Ligne>
                {apercu.taxes.map((x) => (
                  <Ligne key={x.nom ?? "taxes"} droite={x.montant}>
                    {x.nom ?? t("taxe")}
                  </Ligne>
                ))}
                <Ligne droite={<strong className={css.total}>{apercu.total}</strong>}>
                  <TitreDetail titre={t("aPayer")} detail={apercu.fin4 ? t("carte", { fin: apercu.fin4 }) : t("carteSans")} />
                </Ligne>
              </div>
              <Souci>{refus === "montant" || refus === "refus" || refus === "arret" ? t(refus) : refus === "ferme" || refus === "absent" || refus === "espace" ? c(refus) : message(reponse)}</Souci>
              {refus === "refus" ? <Lien href={route(offre === "pro" ? "PrfCarte" : "AboCarte")}>{t("autreCarte")}</Lien> : null}
              {exemple ? (
                <BoutonLien variante="y" grand href={route("AboChange")}>
                  {t("passer", { total: apercu.total })}
                </BoutonLien>
              ) : (
                <form action={envoyer} className={css.forme}>
                  <input type="hidden" name="offre" value={offre} />
                  <input type="hidden" name="vu" value={apercu.cents} />
                  <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
                    {t("passer", { total: apercu.total })}
                  </Bouton>
                </form>
              )}
              <Texte taille={15} gris>
                {t(rappel ? "rappel" : "sansRappel", { date: apercu.prochain })}
              </Texte>
            </Carte>
          ) : (
            <Note ton="reussite" icone="coche">
              {t("actuelle")}
            </Note>
          )}
        </>
      )}
    </CoqueAbo>
  );
}
