import { useTranslations } from "next-intl";
import { Titre } from "@/ui";
import { PROVINCES_CODES, type Province } from "../licence";
import { PageSite, Section } from "../Vitrine";
import { Formulaire, type DepartDevis } from "./Formulaire";

const VIDE: DepartDevis = { ecole: "", province: "QC", nom: "", courriel: "", eleves: "", demo: false };

/** Dans l'application, tout est vide au départ, et la case de démonstration n'est jamais cochée d'avance. */
export function EcoDevis({ depart, provinces = PROVINCES_CODES, pdf }: { depart?: Partial<DepartDevis>; provinces?: readonly Province[]; pdf?: boolean }) {
  const t = useTranslations("site.EcoDevis");
  return (
    <PageSite>
      <Section pile="large">
        <Titre aspect="vitrine">{t("titre")}</Titre>
        <Formulaire depart={{ ...VIDE, ...depart }} provinces={provinces} pdf={pdf} />
      </Section>
    </PageSite>
  );
}
