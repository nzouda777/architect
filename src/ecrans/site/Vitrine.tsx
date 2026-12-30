import type { ComponentProps, ReactNode } from "react";
import { Aller, Apercu, cx, EntetePublic, PiedPublic } from "@/ui";
import css from "./Vitrine.module.css";

export type Fond = "blanc" | "creme" | "lavande" | "nuit" | "bleu" | "jaune" | "lac" | "violet";

/** En-tête, contenu et pied d'une page publique. `recit` : grands textes à 1,55 d'interligne ; sinon 1,45. */
export function PageSite({ recit, children }: { recit?: boolean; children: ReactNode }) {
  return (
    <div className={cx(css.page, recit ? css.recit : css.fiche)}>
      <EntetePublic />
      <main>{children}</main>
      <PiedPublic />
    </div>
  );
}

/** Bande sur toute la largeur. `pile` : enfants en colonne, 30 px entre eux, ou 20 px avec `serre`. */
export function Section({ fond = "blanc", pile, className, children }: { fond?: Fond; pile?: "large" | "serre"; className?: string; children: ReactNode }) {
  return (
    <section className={cx(css.section, css[fond])}>
      <div className={cx(css.largeur, pile && css.pile, pile === "serre" && css.serre, className)}>{children}</div>
    </section>
  );
}

export const Chapeau = ({ children }: { children: ReactNode }) => <p className={css.chapeau}>{children}</p>;

/** Un texte à côté d'un écran de l'application montré en réduction. `inverse` : l'écran à gauche. */
export function SectionApercu({ fond = "blanc", inverse, hauteur, ecran, children }: { fond?: Fond; inverse?: boolean; hauteur?: number; ecran: ReactNode; children: ReactNode }) {
  return (
    <section className={cx(css.sectionApercu, css[fond])}>
      <div className={cx(css.largeur, css.apercuLigne, inverse && css.inverse)}>
        <div className={css.apercuTexte}>{children}</div>
        <Apercu hauteur={hauteur} className={css.apercu}>
          {ecran}
        </Apercu>
      </div>
    </section>
  );
}

/** Grand lien jaune des pages `recit`. */
export const Appel = ({ className, ...reste }: ComponentProps<typeof Aller>) => <Aller className={cx(css.appel, className)} {...reste} />;

/** Bande bleue qui termine une page. */
export function SectionFinale({ titre, children }: { titre: ReactNode; children: ReactNode }) {
  return (
    <Section fond="bleu" className={css.fin}>
      {titre}
      {children}
    </Section>
  );
}
