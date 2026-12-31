import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, CoqueEleve, Rang, RondIcone, Texte, Titre, type Eleve } from "@/ui";
import css from "./ElvTitre.module.css";

export interface DonneesTitre {
  eleve: Eleve;
  titre: string;
  mois: string;
  /** Aucune bourse ne peut être créée aujourd'hui : la phrase n'est montrée que si le tournoi en a vraiment une. */
  bourse: boolean;
}
export function ElvTitre({ eleve, titre, mois, bourse }: DonneesTitre) {
  const t = useTranslations("eleve.ElvTitre");
  return (
    <CoqueEleve actif="ElvTournoi" ciel="violet" sommet={false} eleve={eleve}>
      <div className={css.centre} data-lire="">
        <RondIcone icone="trophee" ton="jaune" taille={150} />
        <Titre aspect="vitrine">{titre}</Titre>
        <Texte taille={21}>{t("texte", { mois })}</Texte>
        <Rang repartir="centre">
          <BoutonLien variante="y" grand href={route("ElvMaison")}>
            {t("maison")}
          </BoutonLien>
          <BoutonLien variante="s" grand href={route("ElvTournoi")}>
            {t("retour")}
          </BoutonLien>
        </Rang>
        {bourse ? <Texte taille={16}>{t("bourse")}</Texte> : null}
      </div>
    </CoqueEleve>
  );
}
