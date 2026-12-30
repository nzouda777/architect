import { useTranslations } from "next-intl";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import type { QuotaVue } from "../contrats";
import type { GestesIA } from "../gestes";
import type { Depart } from "../MoteurIA/Depot";
import { CadreMoteur, MoteurIA, type MoteurVue } from "../MoteurIA/MoteurIA";
import css from "./CoursIA.module.css";

/** Mes cours et leurs jeux. CoursIAAjout est le même écran, avec le formulaire ouvert. */
export function CoursIA({ prof, vue, quota, gestes, depart }: { prof: Prof; vue: MoteurVue; quota: QuotaVue; gestes?: GestesIA; depart?: Depart }) {
  const t = useTranslations("ia.CoursIA");
  return (
    <CoqueProf prof={prof} actif="CoursIA" className={css.page} classeContenu={css.contenu}>
      <div className={css.entete}>
        <div>
          <h1 className={css.titre}>{t("titre")}</h1>
          <p className={css.texte}>{t("texte")}</p>
        </div>
        <strong className={css.quota}>{t("quota", { n: quota.utilises, max: quota.max })}</strong>
      </div>
      <CadreMoteur>
        <MoteurIA admin={false} vue={vue} gestes={gestes} depart={depart} />
      </CadreMoteur>
    </CoqueProf>
  );
}
