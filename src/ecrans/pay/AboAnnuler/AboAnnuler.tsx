"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { arreterAbonnement } from "@/server/actions/pay";
import { Bouton, BoutonLien, Carte, ChoixCartes, EntetePage, Grille, Icone, Lien, Ligne, Rang, Titre } from "@/ui";
import { CoqueAbo, offreDuCadre, type CadreAbo } from "../Coque";

const RAISONS = ["prix", "peu_utilise", "manque", "autre"] as const;
export type RaisonArret = (typeof RAISONS)[number];

function Liste({ titre, lignes, garde }: { titre: string; lignes: string[]; garde?: boolean }) {
  return (
    <Carte>
      <Titre niveau={2}>{titre}</Titre>
      <div>
        {lignes.map((x, i) => (
          <Ligne key={x} premiere={i === 0} droite={<Icone nom={garde ? "coche" : "croix"} taille={22} trait={3} couleur={garde ? "#1B6B3C" : "#A32E0E"} />}>
            {x}
          </Ligne>
        ))}
      </div>
    </Carte>
  );
}
/** L'arrêt se confirme en un geste. Aucune raison n'est choisie d'avance, aucune n'est demandée. */
function Confirmer({ cadre, raison, confirmer, garder, exemple }: { cadre: CadreAbo; raison: string; confirmer: string; garder: string; exemple?: boolean }) {
  const c = useTranslations("pay.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(arreterAbonnement);
  const pro = cadre.espace === "enseignant";
  return (
    <>
      <Souci>{donnees ? c(donnees.etat) : message(reponse)}</Souci>
      <Rang>
        {exemple ? (
          <BoutonLien variante="r" grand href={route(pro ? "PrfArrete" : "AboArrete")}>
            {confirmer}
          </BoutonLien>
        ) : (
          <form action={envoyer}>
            <input type="hidden" name="offre" value={offreDuCadre(cadre)} />
            <input type="hidden" name="raison" value={raison} />
            <Bouton type="submit" variante="r" grand enCours={enCours}>
              {confirmer}
            </Bouton>
          </form>
        )}
        <BoutonLien grand href={route(pro ? "PrfAbonnement" : "AboGestion")}>
          {garder}
        </BoutonLien>
      </Rang>
    </>
  );
}

/** `jusquAu` nul : un paiement est en retard, l'arrêt est immédiat et plus rien n'est demandé. */
export function AboAnnuler({ cadre, jusquAu, enfants, exemple }: { cadre: CadreAbo; jusquAu: string | null; enfants: { prenom: string; nombre: number }; exemple?: boolean }) {
  const t = useTranslations("pay.AboAnnuler");
  const c = useTranslations("pay.commun");
  const [raison, setRaison] = useState<RaisonArret | "">("");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={route("AboGestion")}>{c("retour")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <Grille min={300}>
        <Liste garde titre={t("gardez")} lignes={[jusquAu ? t("acces", { date: jusquAu }) : t("accesEchec"), ...(enfants.nombre ? [t("progres", enfants)] : []), ...(jusquAu ? [t("defis")] : [])]} />
        <Liste titre={t(jusquAu ? "ensuite" : "toutDeSuite")} lignes={[t("jeux"), t("bilan"), t("sansConnexion")]} />
      </Grille>
      <Carte>
        <Titre niveau={3}>{t("pourquoi")}</Titre>
        <ChoixCartes<RaisonArret | ""> min={180} etiquette={t("raison")} options={RAISONS.map((r) => ({ valeur: r, texte: t(`raisons.${r}`, enfants) }))} valeur={raison} onChange={(r) => setRaison(r === raison ? "" : r)} />
        <Confirmer cadre={cadre} raison={raison} confirmer={t("confirmer")} garder={t("garder")} exemple={exemple} />
      </Carte>
    </CoqueAbo>
  );
}

export function PrfArret({ cadre, jusquAu, quota, exemple }: { cadre: CadreAbo; jusquAu: string | null; quota: { gratuits: number; pro: number }; exemple?: boolean }) {
  const t = useTranslations("pay.PrfArret");
  const c = useTranslations("pay.commun");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={route("PrfAbonnement")}>{c("retour")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <Grille min={300}>
        <Liste garde titre={t("gardez")} lignes={[jusquAu ? t("acces", { date: jusquAu }) : t("accesEchec"), t("jeux"), t("progres")]} />
        <Liste titre={t(jusquAu ? "ensuite" : "toutDeSuite")} lignes={[t("ia", quota), t("classe"), t("exports")]} />
      </Grille>
      <Carte>
        <Confirmer cadre={cadre} raison="" confirmer={t("confirmer")} garder={t("garder")} exemple={exemple} />
      </Carte>
    </CoqueAbo>
  );
}
