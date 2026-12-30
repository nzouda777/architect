"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { compterAuTableau } from "@/server/actions/prof-a";
import { Bouton, BoutonLien, Carte, ChoixSegmente, cx, Ligne, Logo, Rang, Texte, Titre } from "@/ui";
import { ESTIMATIONS } from "../contrats";
import css from "./PrfDirect.module.css";

export type Estimation = (typeof ESTIMATIONS)[number];
export type Question = { id: string; texte: string; choix: readonly string[]; reponse: string; explication: string };
export type Tableau = {
  /** Partie déjà commencée, défi ou jeu : ce que porte l'adresse. */
  id: string;
  jeu: string;
  /** Défi lié : « Terminer » mène à ses résultats. */
  defi: string | null;
  questions: readonly Question[];
  position: number;
  estimations: Readonly<Record<string, Estimation>>;
};

const FORMES = ["M20 3L38 36H2Z", "M20 2L38 20L20 38L2 20Z", "M20 2A18 18 0 1 1 19.9 2Z", "M4 4H36V36H4Z"] as const;

export function PrfDirect({ partie: p, revelee = false, estimation = "" }: { partie: Tableau; revelee?: boolean; estimation?: Estimation | "" }) {
  const t = useTranslations("prof-a.PrfDirect");
  const message = useMessage();
  const router = useRouter();
  const titre = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState(p.id);
  const [n, setN] = useState(p.position);
  const [montree, setMontree] = useState(revelee);
  const [choix, setChoix] = useState<Estimation | "">(estimation);
  const [comptes, setComptes] = useState(p.estimations);
  const [fini, setFini] = useState(false);
  const [reponse, setReponse] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();
  const premier = useRef(true);
  // Le lecteur d'écran et le clavier suivent la question, sa réponse, puis le bilan.
  useEffect(() => {
    if (premier.current) premier.current = false;
    else titre.current?.focus();
  }, [n, montree, fini]);

  const total = p.questions.length;
  const q = p.questions[n];
  const derniere = n >= total - 1;
  const suivre = (terminer: boolean) =>
    lancer(async () => {
      const r = await compterAuTableau({ partie: session, question: n, estimation: choix, terminer });
      setReponse(r);
      if (r.etat !== "ok") return;
      setSession(r.donnees.partie);
      if (q && choix) setComptes({ ...comptes, [q.id]: choix });
      if (terminer) {
        if (p.defi) router.push(route("PrfResultats", { id: p.defi }));
        else setFini(true);
        return;
      }
      setN(n + 1);
      setMontree(false);
      setChoix("");
    });
  const rejouer = () => {
    // Une nouvelle partie, sur le même jeu.
    setSession(p.defi ?? p.jeu);
    setN(0);
    setMontree(false);
    setChoix("");
    setComptes({});
    setFini(false);
  };

  if (!q || fini)
    return (
      <main className={cx(css.scene, css.verte)}>
        <Rang repartir="entre">
          <Logo taille="page" />
          <BoutonLien variante="s" href={route("PrfAccueil")}>
            {t("retour")}
          </BoutonLien>
        </Rang>
        <div className={css.reponse} ref={titre} tabIndex={-1}>
          <Titre aspect="vitrine">{q ? t("fini") : t("aucuneQuestion")}</Titre>
          {q ? <p className={css.explication}>{t("finiTexte")}</p> : null}
        </div>
        {q ? (
          <Carte>
            <div>
              {p.questions.map((x, i) => (
                <Ligne key={x.id} premiere={i === 0} droite={comptes[x.id] ? t(comptes[x.id]!) : t("nonCompte")}>
                  {x.texte}
                </Ligne>
              ))}
            </div>
            <Rang>
              <BoutonLien variante="y" href={`${route("PrfDefi")}?jeu=${p.jeu}`}>
                {t("donnerEnDefi")}
              </BoutonLien>
              <Bouton variante="s" onClick={rejouer}>
                {t("rejouer")}
              </Bouton>
            </Rang>
          </Carte>
        ) : null}
      </main>
    );

  if (montree)
    return (
      <main className={cx(css.scene, css.verte)}>
        <Rang repartir="entre">
          <Logo taille="page" />
          <strong className={css.compteur}>{t("question", { n: n + 1, total })}</strong>
        </Rang>
        <div className={css.reponse} ref={titre} tabIndex={-1}>
          <Titre aspect="vitrine">{t("reponse", { reponse: q.reponse })}</Titre>
          {q.explication ? <p className={css.explication}>{q.explication}</p> : null}
        </div>
        <div className={css.comptage}>
          <Titre niveau={2}>{t("combien")}</Titre>
          <div className={css.choix}>
            <ChoixSegmente etiquette={t("reponses")} options={ESTIMATIONS.map((valeur) => ({ valeur, texte: t(valeur) }))} valeur={choix} onChange={setChoix} />
          </div>
        </div>
        <Souci>{message(reponse)}</Souci>
        <Rang>
          {derniere ? null : (
            <Bouton variante="y" grand enCours={enCours} onClick={() => suivre(false)}>
              {t("suivante")}
            </Bouton>
          )}
          <Bouton variante={derniere ? "y" : "s"} grand disabled={enCours} onClick={() => suivre(true)}>
            {t("terminer")}
          </Bouton>
        </Rang>
      </main>
    );

  return (
    <main className={css.scene}>
      <Rang repartir="entre">
        <Logo taille="page" />
        <div className={css.haut}>
          <strong className={css.compteur}>{t("question", { n: n + 1, total })}</strong>
          <BoutonLien variante="s" href={route("PrfAccueil")}>
            {t("arreter")}
          </BoutonLien>
        </div>
      </Rang>
      <div className={css.question} ref={titre} tabIndex={-1}>
        <Titre aspect="vitrine">{q.texte}</Titre>
      </div>
      {q.choix.length > 1 ? (
        <div className={css.cartons}>
          {q.choix.map((x, i) => (
            <div key={x} className={cx(css.carton, css[`forme${i}`])}>
              <svg width="46" height="46" viewBox="0 0 40 40" aria-hidden="true">
                <path d={FORMES[i]} fill="#141B3D" />
              </svg>
              {x}
            </div>
          ))}
        </div>
      ) : null}
      <Rang repartir="entre">
        <Texte taille={19}>{q.choix.length > 1 ? t("consigne") : t("consigneSansChoix")}</Texte>
        <Rang>
          <BoutonLien variante="s" href={route("PrfMateriel")}>
            {t("cartons")}
          </BoutonLien>
          <Bouton variante="y" grand onClick={() => setMontree(true)}>
            {t("montrer")}
          </Bouton>
        </Rang>
      </Rang>
    </main>
  );
}
