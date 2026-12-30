"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { BoutonLien, Carte, ChoixSegmente, CoqueEspace, EntetePage, Icone, Note, Texte, Titre } from "@/ui";
import { Mesure } from "../Mesure";
import type { CadreEcole } from "../types";

export interface DonneesRapport extends CadreEcole {
  saison: string;
  /** Aucun nombre d'élèves : avec lui, deux moyennes suffiraient à retrouver un petit groupe. */
  niveaux: { cle: string; nom: string; notions: { nom: string; taux: number }[] }[];
  depart?: string;
  pdf: string;
}

export function EcoRapport({ utilisateur, saison, niveaux, depart, pdf }: DonneesRapport) {
  const t = useTranslations("ecole.EcoRapport");
  const [cle, setCle] = useState(depart ?? niveaux[0]?.cle ?? "");
  const niveau = niveaux.find((n) => n.cle === cle);
  return (
    <CoqueEspace espace="ecole" actif="EcoRapport" utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} sousTitre={t("texte", { saison })}>
        {niveaux.length ? (
          <BoutonLien variante="s" href={pdf} download>
            <Icone nom="telecharger" />
            {t("pdf")}
          </BoutonLien>
        ) : null}
      </EntetePage>
      {niveaux.length ? <ChoixSegmente etiquette={t("niveau")} options={niveaux.map((n) => ({ valeur: n.cle, texte: n.nom }))} valeur={cle} onChange={setCle} /> : null}
      <Carte>
        <Titre niveau={2}>{t("reussite")}</Titre>
        {niveau?.notions.length ? niveau.notions.map((n) => <Mesure key={n.nom} {...n} epaisse />) : <Texte taille={16}>{t("vide")}</Texte>}
      </Carte>
      <Note icone="bouclier">{t("regroupe")}</Note>
    </CoqueEspace>
  );
}
