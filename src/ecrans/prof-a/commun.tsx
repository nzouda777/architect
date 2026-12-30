import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Aller, CoqueEspace, cx, type EntreeEnseignant, type Utilisateur } from "@/ui";
import css from "./commun.module.css";

/** Qui regarde, et la classe où mène « Mes classes ». */
export type Prof = { utilisateur: Utilisateur; classe?: string };
export type Notion = { slug: string; nom: string };
export type ClasseCourte = { id: string; nom: string };

export function CoqueProf({ prof, ...reste }: { prof: Prof; actif?: EntreeEnseignant; className?: string; classeContenu?: string; children: ReactNode }) {
  return <CoqueEspace espace="enseignant" utilisateur={prof.utilisateur} classe={prof.classe} {...reste} />;
}

/** « les fractions », « le calcul » : le nom d'une notion avec son article. */
export function useNotion() {
  const t = useTranslations("prof-a.commun");
  return (n: Notion) => t("notion", { slug: n.slug, nom: n.nom.toLowerCase() });
}

/** Un enseignant de plusieurs classes choisit ici laquelle il regarde. Avec une seule classe, rien ne s'affiche. */
export function ChoixClasse({ classes, actuelle, vers }: { classes: readonly ClasseCourte[]; actuelle: string; vers: (id: string) => string }) {
  const t = useTranslations("prof-a.commun");
  if (classes.length < 2) return null;
  return (
    <nav aria-label={t("choisirClasse")} className={css.classes}>
      {classes.map((c) => (
        <Aller key={c.id} href={vers(c.id)} aria-current={c.id === actuelle ? "page" : undefined} className={cx(css.classe, c.id === actuelle && css.classeActive)}>
          {c.nom}
        </Aller>
      ))}
    </nav>
  );
}
