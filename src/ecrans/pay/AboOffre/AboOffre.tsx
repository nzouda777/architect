"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { route } from "@/routes";
import { Aller, BoutonLien, Carte, ChoixSegmente, Etiquette, Grille, Icone, Ligne, Note } from "@/ui";
import { PagePaiement } from "../Coque";
import type { Rythme } from "../prix";
import css from "./AboOffre.module.css";

const Coche = ({ jaune }: { jaune?: boolean }) => <Icone nom="coche" taille={22} trait={3} couleur={jaune ? "#FFC21A" : "#1B6B3C"} />;
const LigneBleue = ({ children }: { children: ReactNode }) => (
  <div className={css.ligne}>
    <div className={css.ligneTexte}>{children}</div>
    <div className={css.ligneIcone}>
      <Coche jaune />
    </div>
  </div>
);

export function AboOffre({ prix, bientot }: { prix: Record<Rythme, string>; /** Le site n'a pas encore de paiement. */ bientot?: boolean }) {
  const t = useTranslations("pay.AboOffre");
  const [rythme, setRythme] = useState<Rythme>("mois");
  return (
    <PagePaiement>
      <main className={css.contenu}>
        <div className={css.haut}>
          <h1 className={css.titre}>{t("titre")}</h1>
          <p className={css.sousTitre}>{t("sousTitre")}</p>
        </div>
        <div className={css.choix}>
          <ChoixSegmente etiquette={t("facturation")} options={[{ valeur: "mois", texte: t("mois") }, { valeur: "an", texte: t("an") }]} valeur={rythme} onChange={setRythme} />
        </div>
        <Grille min={380} ecart={20}>
          <Carte marge={32}>
            <h2 className={css.nom}>{t("gratuit")}</h2>
            <strong className={css.prix}>{"0 $"}</strong>
            <div>
              <Ligne premiere droite={<Coche />}>
                {t("defis")}
              </Ligne>
              <Ligne droite={<Coche />}>{t("tournois")}</Ligne>
              <Ligne droite={<Coche />}>{t("bilanMois")}</Ligne>
              <Ligne droite={<Etiquette ton="neutre">{t("nonInclus")}</Etiquette>}>{t("jeux")}</Ligne>
            </div>
            <BoutonLien variante="s" grand bloc href={route("FamAccueil")}>
              {t("garder")}
            </BoutonLien>
          </Carte>
          <Carte fond="bleu" marge={32}>
            <h2 className={css.nom}>{t("famille")}</h2>
            <div>
              <strong className={css.prix}>{prix[rythme]}</strong> {t(`avantTaxes.${rythme}`)}
            </div>
            <div>
              <Ligne premiere droite={<Coche jaune />}>
                {t("jeux")}
              </Ligne>
              <LigneBleue>{t("bilanSemaine")}</LigneBleue>
              <LigneBleue>{t("sansConnexion")}</LigneBleue>
              <LigneBleue>{t("enfants")}</LigneBleue>
            </div>
            {bientot ? (
              <p>{t("bientot")}</p>
            ) : (
              <BoutonLien variante="y" grand bloc href={`${route("AboPaiement")}${rythme === "an" ? "?rythme=an" : ""}`}>
                {t("choisir")}
              </BoutonLien>
            )}
          </Carte>
        </Grille>
        <Note icone="bouclier">{t("equite")}</Note>
        <p className={css.autres}>
          <Aller href={route("Tarifs")}>{t("autres")}</Aller>
        </p>
      </main>
    </PagePaiement>
  );
}
