import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Bouton, BoutonLien, Carte, CoqueEleve, Grille, Note, Texte, Titre, type Eleve } from "@/ui";
import css from "./ElvHors.module.css";

export interface CarteHors {
  cle: string;
  titre: string;
  detail: string;
  /** Un lien (avec Internet), un geste (sans), ou ce qui empêche de jouer. */
  href?: string;
  jouer?: () => void;
  arret?: string;
}
export interface DonneesHors {
  eleve?: Eleve;
  titre: string;
  texte: string;
  jeux: CarteHors[];
  /** Entre l'introduction et les jeux. */
  avant?: ReactNode;
  apres?: ReactNode;
}
export function ElvHors({ eleve, titre, texte, jeux, avant, apres }: DonneesHors) {
  const t = useTranslations("eleve.ElvHors");
  return (
    <CoqueEleve actif="Monde" eleve={eleve}>
      <div className={css.intro} data-lire="">
        <Titre aspect="eleve">{titre}</Titre>
        <Texte taille={19}>{texte}</Texte>
      </div>
      {avant}
      {jeux.length ? (
        <Grille min={260}>
          {jeux.map((j) => (
            <Carte key={j.cle}>
              <Titre niveau={2}>{j.titre}</Titre>
              <Texte taille={16}>{j.detail}</Texte>
              {j.arret ? (
                <Texte taille={16}>
                  <strong>{j.arret}</strong>
                </Texte>
              ) : j.href ? (
                <BoutonLien variante="y" href={j.href}>
                  {t("jouer")}
                </BoutonLien>
              ) : (
                <Bouton variante="y" onClick={j.jouer} aria-label={t("jouerA", { titre: j.titre })}>
                  {t("jouer")}
                </Bouton>
              )}
            </Carte>
          ))}
        </Grille>
      ) : null}
      {apres}
      <Note ton="attente" icone="horsLigne">
        {t("limites")}
      </Note>
    </CoqueEleve>
  );
}
