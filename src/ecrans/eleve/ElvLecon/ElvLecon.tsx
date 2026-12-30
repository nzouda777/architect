"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { finirLecon } from "@/server/actions/eleve";
import { Bouton, BoutonLien, Carte, CoqueEleve, Icone, Note, Rang, Texte, type Eleve } from "@/ui";
import commun from "../commun.module.css";
import { Entete } from "../Entete";
import { lire, taire } from "../voix";
import css from "./ElvLecon.module.css";

export interface DonneesLecon {
  eleve: Eleve;
  id: string;
  titre: string;
  /** Une liste de phrases par page. `sujet` : début de phrase en gras. */
  pages: { sujet?: string; texte: string }[][];
  dessin?: "arbre";
  lue: boolean;
  /** Le défi de cette leçon, s'il y en a un d'ouvert. */
  jouer: string | null;
}

export function ElvLecon({ eleve, id, titre, pages, dessin, lue, jouer }: DonneesLecon) {
  const t = useTranslations("eleve.ElvLecon");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(finirLecon);
  const [n, setN] = useState(0);
  const [voix, setVoix] = useState<"repos" | "lit" | "sans">("repos");
  const texte = useRef<HTMLDivElement>(null);
  const tourne = useRef(false);
  const page = pages[n] ?? [];
  const derniere = n >= pages.length - 1;
  const finie = lue || reponse?.etat === "ok";

  // Une nouvelle page se lit depuis son début, au clavier comme à l'écran.
  useEffect(() => {
    if (tourne.current) texte.current?.focus();
  }, [n]);
  useEffect(() => taire, []);

  function tourner(vers: number) {
    taire();
    setVoix("repos");
    tourne.current = true;
    setN(vers);
  }
  async function ecouter() {
    if (voix === "lit") {
      taire();
      setVoix("repos");
      return;
    }
    setVoix("lit");
    const fin = await lire(page.map((p) => `${p.sujet ?? ""} ${p.texte}`.trim()).join(" "));
    if (fin !== "arrete") setVoix(fin === "sans_voix" ? "sans" : "repos");
  }

  return (
    <CoqueEleve actif="ElvClasses" eleve={eleve}>
      <Entete titre={titre} />
      <Carte marge={32} ecart={22}>
        <Rang repartir="entre">
          {/* `action` : un appui avant que la page soit prête est gardé, puis rejoué. */}
          <form action={ecouter} className={commun.form}>
            <Bouton type="submit" variante="s">
              <Icone nom="son" />
              {t(voix === "lit" ? "arreter" : "ecouter")}
            </Bouton>
          </form>
          <Texte taille={16} gris aria-live="polite">
            {t("page", { numero: Math.min(n + 1, pages.length), total: pages.length })}
          </Texte>
        </Rang>
        {voix === "sans" ? (
          <Note ton="attente" annonce>
            {t("sansVoix")}
          </Note>
        ) : null}
        <div className={css.page}>
          {dessin ? <Arbre etiquette={t("arbre")} /> : null}
          <div ref={texte} tabIndex={-1} className={css.texte} data-lire="">
            {page.length ? (
              page.map((p, i) => (
                <p key={i} className={css.phrase}>
                  {p.sujet ? (
                    <>
                      <strong>{p.sujet}</strong>{" "}
                    </>
                  ) : null}
                  {p.texte}
                </p>
              ))
            ) : (
              <p className={css.phrase}>{t("vide")}</p>
            )}
          </div>
        </div>
        <Rang>
          {n > 0 ? (
            <form action={() => tourner(n - 1)} className={commun.form}>
              <Bouton type="submit" grand variante="s">
                {t("precedente")}
              </Bouton>
            </form>
          ) : null}
          {derniere ? (
            finie || !page.length ? null : (
              <form action={envoyer} className={commun.form}>
                <input type="hidden" name="lecon" value={id} />
                <Bouton type="submit" grand enCours={enCours}>
                  {t("finir")}
                </Bouton>
              </form>
            )
          ) : (
            <form action={() => tourner(n + 1)} className={commun.form}>
              <Bouton type="submit" grand>
                {t("suivante")}
              </Bouton>
            </form>
          )}
          {jouer ? (
            <BoutonLien variante="y" grand href={jouer}>
              {t("jouer")}
            </BoutonLien>
          ) : null}
        </Rang>
        {derniere && finie && page.length ? (
          <Note ton="reussite" annonce>
            {t("finie")}
          </Note>
        ) : null}
        <Souci>{message(reponse)}</Souci>
      </Carte>
    </CoqueEleve>
  );
}

const Arbre = ({ etiquette }: { etiquette: string }) => (
  <svg viewBox="0 0 260 260" width="260" height="260" role="img" aria-label={etiquette} className={css.dessin}>
    <path d="M112 130H148V220H112Z" fill="#8A4A24" />
    <path d="M112 216Q90 226 70 250M148 216Q170 226 190 250M130 220V254" stroke="#8A4A24" strokeWidth="12" fill="none" strokeLinecap="round" />
    <circle cx="130" cy="80" r="62" fill="#2C9455" />
    <circle cx="74" cy="108" r="36" fill="#247F47" />
    <circle cx="186" cy="108" r="36" fill="#247F47" />
  </svg>
);
