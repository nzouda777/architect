"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { route } from "@/routes";
import { Bouton, Carte, Champ, Formulaire, Lien, Rang, Texte, Titre } from "@/ui";
import { Section } from "../Vitrine";
import type { Fiche } from "./articles";
import { chercher } from "./recherche";
import css from "./SitAide.module.css";

/** Le champ, puis les réponses à la place des quatre cartes (`children`). */
export function Recherche({ fiches, question: depart = "", fin, children }: { fiches: Fiche[]; question?: string; fin: ReactNode; children: ReactNode }) {
  const t = useTranslations("site.SitAide");
  const [question, setQuestion] = useState(depart);
  const [trouvees, setTrouvees] = useState<Fiche[] | null>(null);
  const resultats = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (trouvees) resultats.current?.focus();
  }, [trouvees]);

  function envoyer(e: FormEvent) {
    e.preventDefault();
    setTrouvees(question.trim() ? chercher(fiches, question) : null);
  }
  return (
    <>
      <Section fond="lavande">
        <Formulaire role="search" onSubmit={envoyer} className={css.formulaire}>
          <Titre aspect="vitrine">{t("titre")}</Titre>
          <div className={css.champ}>
            <Champ etiquette={t("chercher")} type="search" maxLength={200} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </div>
          <Rang>
            <Bouton type="submit" variante="y" grand>
              {t("bouton")}
            </Bouton>
          </Rang>
        </Formulaire>
      </Section>
      <Section pile="large">
        {trouvees ? (
          <Carte fond="gris" ecart={4}>
            <h2 ref={resultats} tabIndex={-1} className={css.resultats}>
              {t("resultats", { nombre: trouvees.length })}
            </h2>
            {trouvees.length ? null : <Texte>{t("aucune")}</Texte>}
            {trouvees.map((f) => (
              <Lien key={f.cle} href={route("SitArticle", { article: f.cle })}>
                {f.titre}
              </Lien>
            ))}
            <Rang className={css.toutes}>
              <Bouton variante="s" onClick={() => setTrouvees(null)}>
                {t("toutes")}
              </Bouton>
            </Rang>
          </Carte>
        ) : (
          children
        )}
        {fin}
      </Section>
    </>
  );
}
