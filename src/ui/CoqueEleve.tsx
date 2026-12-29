import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route } from "@/routes";
import { Aller } from "./Aller";
import { cx } from "./cx";
import { Scene, type Ciel } from "./Decor";
import { Icone } from "./Icone";
import { PERSONNAGES, Portrait, type Personnage } from "./Personnes";
import s from "./CoqueEleve.module.css";

export type EntreeEleve = "Monde" | "ElvMaison" | "ElvClasses" | "ElvTournoi" | "ElvProfil";
export type Eleve = { prenom: string; niveau: number; personnage?: Personnage };

export const ENTREES_ELEVE = [
  { ecran: "Monde", icone: "manette", texte: "iles" },
  { ecran: "ElvMaison", icone: "maison", texte: "maMaison" },
  { ecran: "ElvClasses", icone: "ecole", texte: "mesClasses" },
  { ecran: "ElvTournoi", icone: "trophee", texte: "tournois" },
  { ecran: "ElvProfil", icone: "personne", texte: "moi" },
] as const;

/** Les deux boutons blancs : chercher et nouvelles. */
export function BoutonsEleve() {
  const t = useTranslations("commun.eleve");
  return (
    <>
      <Aller href={route("ElvRecherche")} aria-label={t("chercher")} className={s.rond}>
        <Icone nom="loupe" taille={22} />
      </Aller>
      <Aller href={route("ElvMessages")} aria-label={t("nouvelles")} className={s.rond}>
        <Icone nom="cloche" taille={22} />
      </Aller>
    </>
  );
}

/** Décor, en-tête de l'élève et contenu. `sansEntete` pour la pause, le titre remporté et la bienvenue. */
export function CoqueEleve({
  eleve,
  actif,
  ciel,
  sommet,
  sansEntete,
  className,
  children,
}: {
  eleve?: Eleve;
  actif?: EntreeEleve;
  ciel?: Ciel;
  sommet?: boolean;
  sansEntete?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations("commun.eleve");
  return (
    <Scene ciel={ciel} sommet={sommet}>
      {sansEntete || !eleve ? null : (
        <header className={s.entete}>
          <Aller href={route("ElvProfil")} aria-label={t("monProfil")} className={s.profil}>
            <Portrait taille={46} personnage={eleve.personnage ?? { ...PERSONNAGES.soleil, casque: "#FFFFFF" }} />
            {t("niveau", { prenom: eleve.prenom, niveau: eleve.niveau })}
          </Aller>
          <nav aria-label={t("navigation")} className={s.menu}>
            {ENTREES_ELEVE.map((e) => (
              <Aller key={e.ecran} href={route(e.ecran)} aria-current={e.ecran === actif ? "page" : undefined} className={s.entree}>
                <Icone nom={e.icone} />
                {t(e.texte)}
              </Aller>
            ))}
          </nav>
          <BoutonsEleve />
        </header>
      )}
      <main className={cx(s.contenu, sansEntete && s.sansEntete, className)}>{children}</main>
    </Scene>
  );
}
