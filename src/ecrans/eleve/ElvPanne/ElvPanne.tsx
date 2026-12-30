"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Bouton, BoutonLien, Carte, CoqueEleve, Rang, RondIcone, Texte } from "@/ui";
import { Entete } from "../Entete";

/** Une page absente, en panne ou pas encore construite, dite à un enfant. `reessayer` : refait la page en panne. */
export function ElvPanne({ reessayer, bientot }: { reessayer?: () => void; bientot?: boolean }) {
  const t = useTranslations(reessayer ? "eleve.ElvPanne" : bientot ? "eleve.ElvBientot" : "eleve.ElvAbsente");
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
          <BoutonLien variante={reessayer ? "s" : "y"} grand href={route("Monde")}>
            {t("iles")}
          </BoutonLien>
        </Rang>
      </Carte>
    </CoqueEleve>
  );
}
