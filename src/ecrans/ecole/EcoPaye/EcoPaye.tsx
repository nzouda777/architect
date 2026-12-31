import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, CoqueEspace, EntetePage, Pile, Rang, RondIcone, Texte, Titre } from "@/ui";
import type { CadreEcole } from "../types";

export interface DonneesPaye extends CadreEcole {
  total: string;
  au: string;
  /** Adresse où part la facture acquittée. */
  courriel: string;
  /** Première licence de l'école : elle s'ouvre, elle ne se renouvelle pas. */
  premiere?: boolean;
}

export function EcoPaye({ utilisateur, total, au, courriel, premiere }: DonneesPaye) {
  const t = useTranslations("ecole.EcoPaye");
  return (
    <CoqueEspace espace="ecole" actif="EcoLicence" utilisateur={utilisateur}>
      <EntetePage titre={t(premiere ? "premiere" : "titre")} sousTitre={t("jusquau", { au })} />
      <Carte>
        <Rang>
          <RondIcone icone="coche" ton="reussite" taille={84} />
          <Pile ecart={4}>
            <Titre niveau={2}>{t("paye", { total })}</Titre>
            <Texte taille={16}>{t("courriel", { courriel })}</Texte>
          </Pile>
        </Rang>
        <BoutonLien href={route("EcoAccueil")}>{t("retour")}</BoutonLien>
      </Carte>
    </CoqueEspace>
  );
}
