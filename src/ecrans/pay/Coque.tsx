import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Offre } from "@/ecrans/pay/prix";
import { CoqueEspace, Icone, Logo, type Utilisateur } from "@/ui";
import css from "./Coque.module.css";

export type CadreFamille = { espace: "famille"; utilisateur: Utilisateur; enfant?: { id: string; prenom: string } };
export type CadreProf = { espace: "enseignant"; utilisateur: Utilisateur; classe?: string };
/** Le menu autour d'un écran d'abonnement : l'espace où cette offre se gère. */
export type CadreAbo = CadreFamille | CadreProf;
export const offreDuCadre = (c: CadreAbo): Offre => (c.espace === "famille" ? "famille" : "pro");

export const CoqueAbo = ({ cadre, children }: { cadre: CadreAbo; children: ReactNode }) =>
  cadre.espace === "famille" ? (
    <CoqueEspace actif="AboGestion" {...cadre}>
      {children}
    </CoqueEspace>
  ) : (
    <CoqueEspace {...cadre}>{children}</CoqueEspace>
  );

/** Les pages de paiement n'ont pas de menu : un bandeau, et rien d'autre à faire que payer ou partir. */
export function PagePaiement({ children }: { children: ReactNode }) {
  const t = useTranslations("pay.commun");
  return (
    <div className={css.page}>
      <header className={css.bandeau}>
        <div className={css.bandeauDedans}>
          <Logo taille="page" />
          <span className={css.securise}>
            <Icone nom="cadenas" />
            {t("securise")}
          </span>
        </div>
      </header>
      {children}
    </div>
  );
}
