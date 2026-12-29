import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Aller } from "./Aller";
import { cx } from "./cx";
import s from "./Logo.module.css";

/** Taille de la maison et du mot : espace 32/24, entete 34/24, courriel 30/22, page 34/26, centre 36/28. */
export type TailleLogo = "courriel" | "espace" | "entete" | "page" | "centre";
const COTES: Record<TailleLogo, number> = { courriel: 30, espace: 32, entete: 34, page: 34, centre: 36 };

export function MaisonLogo({ cote, porte = "#0D1B55" }: { cote: number; porte?: string }) {
  return (
    <svg width={cote} height={cote} viewBox="0 0 34 34" aria-hidden="true">
      <rect x="3" y="15" width="28" height="16" fill="#F0764B" />
      <path d="M0 16L17 3L34 16Z" fill="#FFC21A" />
      <rect x="13" y="20" width="8" height="11" fill={porte} />
    </svg>
  );
}

/** Logo avec lien vers l'accueil public. */
export function Logo({ taille = "espace", surClair = false, className }: { taille?: TailleLogo; surClair?: boolean; className?: string }) {
  const t = useTranslations("commun.logo");
  return (
    <Aller href={route("Accueil")} aria-label={t("accueil")} className={cx(s.logo, s[taille], surClair && s.surClair, className)}>
      <MaisonLogo cote={COTES[taille]} />
      {t("nom")}
    </Aller>
  );
}
