import { useTranslations } from "next-intl";
import { JOUEUR_DEMO, MISSION_DEMO } from "@/ecrans/jeux/Monde/demonstration";
import { Monde } from "@/ecrans/jeux/Monde/Monde";
import { route } from "@/routes";
import { Apercu } from "@/ui";
import { Appel, PageSite, Section, SectionFinale } from "../Vitrine";
import vitrine from "../Vitrine.module.css";
import css from "./APropos.module.css";

export function APropos() {
  const t = useTranslations("site.APropos");
  return (
    <PageSite recit>
      <Section fond="jaune" className={css.tete}>
        <div className={css.intro}>
          <h1>{t("titre")}</h1>
          <p className={css.texte}>{t("texte")}</p>
        </div>
        <Apercu className={vitrine.apercu}>
          <Monde joueur={JOUEUR_DEMO} mission={MISSION_DEMO} depart="calcul" integre />
        </Apercu>
      </Section>
      <Section className={css.principes}>
        {(["enseignant", "notion", "classe", "enfant"] as const).map((p) => (
          <div key={p}>
            <h3 className={css.principe}>{t(`principes.${p}.titre`)}</h3>
            <p className={css.principeTexte}>{t(`principes.${p}.texte`)}</p>
          </div>
        ))}
      </Section>
      <Section fond="lavande">
        <h2>{t("equipe")}</h2>
        <div className={css.equipe}>
          {(["direction", "pedagogie", "technologie"] as const).map((r) => (
            <div key={r}>
              <div className={css.portrait}>{t("portrait")}</div>
              <strong className={css.nom}>{t("nom")}</strong>
              {t(`roles.${r}`)}
            </div>
          ))}
        </div>
      </Section>
      <SectionFinale titre={<h2 className={vitrine.finTitre}>{t("fin")}</h2>}>
        <Appel href={route("Inscription")}>{t("essayer")}</Appel>
      </SectionFinale>
    </PageSite>
  );
}
