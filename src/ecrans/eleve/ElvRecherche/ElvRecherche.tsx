"use client";

import { useTranslations } from "next-intl";
import { startTransition, useEffect, useRef, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { chercher } from "@/server/actions/eleve";
import { BoutonLien, Carte, Champ, CoqueEleve, Ligne, Texte, TitreDetail, type Eleve } from "@/ui";
import commun from "../commun.module.css";
import { Entete } from "../Entete";
import css from "./ElvRecherche.module.css";

export interface Trouvailles {
  mot: string;
  /** « moins » : on a compris « soustraction ». */
  compris: string | null;
  resultats: ({ id: string; titre: string } & ({ genre: "jeu"; jeu: string } | { genre: "lecon"; classe: string | null }))[];
}
const PAUSE = 450;

/** Le mot cherché part dans le corps de la demande, jamais dans l'adresse. */
export function ElvRecherche({ eleve, depart }: { eleve: Eleve; depart?: Trouvailles }) {
  const t = useTranslations("eleve.ElvRecherche");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(chercher);
  const [mot, setMot] = useState(depart?.mot ?? "");
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);
  const trouve = donnees ?? (reponse ? null : (depart ?? null));

  function taper(v: string) {
    setMot(v);
    clearTimeout(minuterie.current);
    if (!v.trim()) return;
    minuterie.current = setTimeout(() => {
      const d = new FormData();
      d.set("mot", v);
      startTransition(() => envoyer(d));
    }, PAUSE);
  }
  return (
    <CoqueEleve eleve={eleve}>
      <Entete titre={t("titre")} />
      <Carte marge={28}>
        <form
          role="search"
          action={(d) => {
            clearTimeout(minuterie.current);
            envoyer(d);
          }}
          className={commun.form}
        >
          <Champ etiquette={t("champ")} name="mot" type="search" enterKeyHint="search" value={mot} onChange={(e) => taper(e.target.value)} maxLength={60} autoComplete="off" />
        </form>
        <div role="status" aria-busy={enCours} className={css.etat}>
          {!trouve || !mot.trim() ? (
            reponse && reponse.etat !== "ok" ? null : <Texte taille={16} gris>{t("aide")}</Texte>
          ) : trouve.compris ? (
            <Texte taille={16} gris>
              {t("compris", { mot: trouve.compris })}
            </Texte>
          ) : trouve.resultats.length ? (
            <Texte taille={16} gris>
              {t("trouve", { nombre: trouve.resultats.length })}
            </Texte>
          ) : null}
          {trouve && mot.trim() && !trouve.resultats.length ? <Texte taille={18}>{t("rien")}</Texte> : null}
        </div>
        {trouve?.resultats.length && mot.trim() ? (
          <div>
            {trouve.resultats.map((r, i) => {
              const action = t(r.genre === "jeu" ? "jouer" : "lire");
              return (
                <Ligne
                  key={r.id}
                  premiere={i === 0}
                  droite={
                    <BoutonLien variante={r.genre === "jeu" ? "y" : "s"} href={r.genre === "jeu" ? r.jeu : route("ElvLecon", { id: r.id })} aria-label={t("vers", { action, titre: r.titre })}>
                      {action}
                    </BoutonLien>
                  }
                >
                  <TitreDetail titre={r.titre} detail={r.genre === "jeu" ? t("jeu") : r.classe ? t("leconDe", { classe: r.classe }) : t("lecon")} />
                </Ligne>
              );
            })}
          </div>
        ) : null}
        <Souci>{message(reponse)}</Souci>
      </Carte>
    </CoqueEleve>
  );
}
