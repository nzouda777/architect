import { useTranslations } from "next-intl";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { route } from "@/routes";
import { quitterEleve } from "@/server/actions/cpt";
import { BoutonLien, CoqueEleve, Rang, Texte, Titre } from "@/ui";
import { MaisonDecors, type Decors } from "../MaisonDecors";
import css from "./ElvPause.module.css";

export interface DonneesPause {
  decors: Decors;
  motif: { cle: "fini"; minutes: number; retour: string } | { cle: "tard"; retour: string } | { cle: "tot"; heure: string };
  /** Un devoir ouvert n'est jamais bloqué. */
  devoir?: string;
  /** Un parent regarde ce que verra son enfant : ses liens mènent à son propre espace. */
  parent?: { prenom: string; bilan: string; temps: string };
}

export function ElvPause({ decors, motif, devoir, parent }: DonneesPause) {
  const t = useTranslations("eleve.ElvPause");
  return (
    <CoqueEleve sansEntete sommet={false}>
      <div className={css.centre}>
        <MaisonDecors decors={decors} etiquette={t("dessin")} className={css.dessin} />
        <div className={css.texte} data-lire="">
          <Titre aspect="vitrine">{t(motif.cle === "tot" ? "titreTot" : "titre")}</Titre>
          <Texte taille={21}>{motif.cle === "fini" ? t("fini", { minutes: motif.minutes, retour: motif.retour }) : motif.cle === "tard" ? t("tard", { retour: motif.retour }) : t("tot", { heure: motif.heure })}</Texte>
        </div>
        <Rang repartir="centre">
          <BoutonLien variante="y" grand href={parent ? parent.bilan : route("ElvProfil")}>
            {t("appris")}
          </BoutonLien>
          {parent ? (
            <BoutonLien variante="s" grand href={parent.temps}>
              {t("revenir")}
            </BoutonLien>
          ) : (
            <Changer>{t("changer")}</Changer>
          )}
        </Rang>
        {devoir ? (
          <Rang repartir="centre">
            <Texte taille={17}>{t("devoirOuvert")}</Texte>
            <BoutonLien variante="s" href={devoir}>
              {t("faireDevoir")}
            </BoutonLien>
          </Rang>
        ) : (
          <Texte taille={17}>{parent ? t("parent", { prenom: parent.prenom }) : t("devoir")}</Texte>
        )}
      </div>
    </CoqueEleve>
  );
}
const Changer = ({ children }: { children: string }) => (
  <FormAction action={quitterEleve} variante="s" grand>
    {children}
  </FormAction>
);
