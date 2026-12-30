import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Lien } from "@/ui";
import type { EtatIA } from "./contrats";
import css from "./Fichiers.module.css";

/** L'IA est fermée, ou un faux modèle répond : l'écran le dit avant tout geste, et montre le Studio. Rien quand tout va. */
export function AvisIA({ ia, equipe }: { ia: EtatIA; equipe?: boolean }) {
  const t = useTranslations("ia.etat");
  if (ia.ouverte) return ia.essai ? <p className={css.avis}>{t("essai")}</p> : null;
  return (
    <p role="status" className={css.avis}>
      <strong>{t(ia.raison)}</strong> {t("suite")} {equipe ? null : <Lien href={route("Studio")}>{t("studio")}</Lien>}
    </p>
  );
}
