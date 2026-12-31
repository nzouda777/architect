"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { EQUIPE_MAX, EQUIPE_MIN, partager } from "@/jeux/equipe";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { enregistrerEquipes } from "@/server/actions/equipes-classe";
import type { Forme } from "@/server/prof-a/equipes";
import { Bouton, Carte, EntetePage, Formulaire, Lien, Liste, Note, Rang, Texte } from "@/ui";
import { cheminEquipes } from "../contrats";
import { CoqueProf, type Prof } from "../commun";
import css from "./PrfEquipes.module.css";

export interface EquipesVue {
  classe: { id: string; nom: string };
  jeux: { id: string; nom: string }[];
  jeu: string | null;
  /** `equipe` : son numéro, ou 0. */
  eleves: { id: string; nom: string; equipe: number }[];
}

/** Sans maquette : l'enseignant forme les équipes d'un jeu, à la main ou au hasard. */
export function PrfEquipes({ prof, vue: v }: { prof: Prof; vue: EquipesVue }) {
  const t = useTranslations("prof-a.PrfEquipes");
  const message = useMessage();
  const router = useRouter();
  const [places, setPlaces] = useState(() => Object.fromEntries(v.eleves.map((e) => [e.id, e.equipe])));
  const [reponse, setReponse] = useState<Reponse<Forme> | null>(null);
  const [enCours, lancer] = useTransition();
  const nombre = Math.max(2, Math.ceil(v.eleves.length / EQUIPE_MIN));
  const donnees = reponse?.etat === "ok" ? reponse.donnees : null;
  const changer = (p: Record<string, number>) => (setPlaces(p), setReponse(null));

  function hasard() {
    const melange = v.eleves.map((e) => ({ e, n: Math.random() })).sort((a, b) => a.n - b.n);
    changer(Object.fromEntries(partager(melange).flatMap((l, k) => l.map(({ e }) => [e.id, k + 1]))));
  }
  const enregistrer = () =>
    lancer(async () => {
      if (v.jeu) setReponse(await enregistrerEquipes({ classe: v.classe.id, jeu: v.jeu, places: v.eleves.map((e) => ({ eleve: e.id, equipe: places[e.id] ?? 0 })) }).catch((): Reponse<never> => ({ etat: "refuse" })));
    });
  return (
    <CoqueProf prof={prof} actif="Classe">
      <EntetePage retour={<Lien href={route("Classe", { id: v.classe.id })}>{t("retour", { classe: v.classe.nom })}</Lien>} titre={t("titre", { classe: v.classe.nom })} sousTitre={t("sousTitre")} />
      <Carte>
        {!v.jeu ? (
          <Note ton="attente">{t("aucunJeu")}</Note>
        ) : v.eleves.length < EQUIPE_MIN ? (
          <Note ton="attente">{t("peuDEleves")}</Note>
        ) : (
          <Formulaire
            onSubmit={(e) => {
              e.preventDefault();
              enregistrer();
            }}
            className={css.form}
          >
            <Liste etiquette={t("jeu")} value={v.jeu} onChange={(e) => router.push(`${cheminEquipes(v.classe.id)}?jeu=${e.target.value}`)}>
              {v.jeux.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.nom}
                </option>
              ))}
            </Liste>
            <Texte taille={16}>{t("regle", { min: EQUIPE_MIN, max: EQUIPE_MAX })}</Texte>
            <Rang>
              <Bouton variante="s" onClick={hasard}>
                {t("hasard")}
              </Bouton>
              <Bouton variante="s" onClick={() => changer({})}>
                {t("vider")}
              </Bouton>
            </Rang>
            <div className={css.eleves}>
              {v.eleves.map((e) => (
                <Liste key={e.id} etiquette={e.nom} value={places[e.id] ?? 0} onChange={(x) => changer({ ...places, [e.id]: Number(x.target.value) })}>
                  <option value={0}>{t("sans")}</option>
                  {Array.from({ length: nombre }, (_, k) => (
                    <option key={k} value={k + 1}>
                      {t("equipe", { n: k + 1 })}
                    </option>
                  ))}
                </Liste>
              ))}
            </div>
            <Rang>
              <Bouton type="submit" variante="y" grand enCours={enCours}>
                {t("enregistrer")}
              </Bouton>
            </Rang>
            {donnees?.etat === "forme" ? (
              <Note ton="reussite" annonce>
                {t("forme", { n: donnees.equipes })}
              </Note>
            ) : null}
            <Souci>{donnees && donnees.etat !== "forme" ? t(`erreurs.${donnees.etat}`, { min: EQUIPE_MIN, max: EQUIPE_MAX }) : message(reponse)}</Souci>
          </Formulaire>
        )}
      </Carte>
    </CoqueProf>
  );
}
