"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Bouton, BoutonLien, Carte, CoqueEleve, Rang, RondIcone, Texte } from "@/ui";
import { Entete } from "../Entete";

/** Une page absente, en panne ou pas encore construite, dite à un enfant. `reessayer` : refait la page en panne. `pause` : tout le service est en entretien. */
export function ElvPanne({ reessayer: refaire, bientot, pause }: { reessayer?: () => void; bientot?: boolean; pause?: boolean }) {
  const reessayer = pause ? () => window.location.reload() : refaire;
  const t = useTranslations(pause ? "eleve.ElvEntretien" : reessayer ? "eleve.ElvPanne" : bientot ? "eleve.ElvBientot" : "eleve.ElvAbsente");
  return (
    <CoqueEleve sansEntete>
      <Entete titre={t("titre")} />
      <Carte marge={32}>
        <RondIcone icone={reessayer ? "engrenage" : bientot ? "drapeau" : "loupe"} ton="jaune" taille={84} />
        <Texte taille={19}>{t("texte")}</Texte>
        <Rang>
          {reessayer ? (
            <Bouton variante="y" grand onClick={reessayer}>
              {t("reessayer")}
            </Bouton>
          ) : null}
          {pause ? null : (
            <BoutonLien variante={reessayer ? "s" : "y"} grand href={route("Monde")}>
              {t("iles")}
            </BoutonLien>
          )}
        </Rang>
      </Carte>
    </CoqueEleve>
  );
}
