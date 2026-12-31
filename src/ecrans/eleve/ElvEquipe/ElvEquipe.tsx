"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { usePresence, type EtatEquipe } from "@/jeux/usePresence";
import type { Reponse } from "@/server/acces/cadre";
import { direPhrase } from "@/server/actions/equipe";
import { BoutonLien, Carte, ChoixSegmente, CoqueEleve, Note, PERSONNAGES, Portrait, Texte, Titre, type Eleve, type Personnage } from "@/ui";
import { Entete } from "../Entete";
import { usePret } from "../Espace";
import css from "./ElvEquipe.module.css";

export interface DonneesEquipe {
  eleve: Eleve;
  phrases: { slug: string; texte: string }[];
  jeu: string;
  depart: EtatEquipe;
  /** Absent sur la maquette : rien n'est envoyé, et chaque place garde les mots écrits par la maquette. */
  id?: string;
  mots?: string[];
}
const AUTRES = [PERSONNAGES.ciel, PERSONNAGES.saumon, PERSONNAGES.menthe];

/** Avant de jouer ensemble. Personne n'écrit : on choisit une phrase de la liste. Personne n'est retenu par un absent. */
export function ElvEquipe({ eleve, phrases, jeu, depart, id, mots }: DonneesEquipe) {
  const t = useTranslations("eleve.ElvEquipe");
  const message = useMessage();
  const pret = usePret();
  const { etat, coupe, demander } = usePresence(id ?? null, depart);
  const { membres, dites } = etat ?? depart;
  const [choisie, setChoisie] = useState(id ? "" : (phrases[0]?.slug ?? ""));
  const [souci, setSouci] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();
  const absents = membres.filter((m) => !m.la && !m.moi);
  const nom = (m: { moi: boolean; prenom: string }) => (m.moi ? t("toi") : m.prenom);
  const visage = (i: number): Personnage => (membres[i]?.moi ? ((id && eleve.personnage) || PERSONNAGES.soleil) : AUTRES[(i - 1 + AUTRES.length) % AUTRES.length]!);

  function dire(slug: string) {
    setChoisie(slug);
    setSouci(null);
    if (!id) return;
    lancer(async () => {
      const r = await direPhrase({ equipe: id, phrase: slug }).catch((): Reponse<never> => ({ etat: "refuse" }));
      if (r.etat !== "ok") return setSouci(r);
      await demander();
    });
  }
  return (
    <CoqueEleve actif="ElvClasses" eleve={eleve}>
      <Entete titre={t("titre")}>{t("sousTitre")}</Entete>
      <Carte marge={28} ecart={18}>
        <ul className={css.places} aria-live="polite">
          {membres.map((m, i) => (
            <li key={m.membre} className={css.place} data-la={m.la || undefined}>
              <Portrait taille={90} personnage={visage(i)} />
              <strong className={css.nom}>{nom(m)}</strong>
              {mots?.[i] ?? t(m.la ? "la" : "arrive")}
            </li>
          ))}
        </ul>
        {id && absents.length ? <Texte taille={17}>{absents.length === membres.length - 1 ? t("seul") : t("sansAttendre")}</Texte> : null}
        <Titre niveau={3}>{t("dire")}</Titre>
        <ChoixSegmente etiquette={t("phrases")} options={phrases.map((p) => ({ valeur: p.slug, texte: p.texte, disabled: Boolean(id) && (!pret || enCours) }))} valeur={choisie} onChange={dire} />
        {id ? (
          <div role="log" aria-label={t("dites")}>
            {dites.map((d) => (
              <Texte key={d.id} taille={18}>
                {t("dit", { nom: nom(membres.find((m) => m.membre === d.membre) ?? { moi: false, prenom: "" }), phrase: d.phrase })}
              </Texte>
            ))}
          </div>
        ) : null}
        <Texte taille={16} gris>
          {t("regle")}
        </Texte>
        {coupe ? (
          <Note ton="attente" icone="horsLigne" annonce>
            {t("coupe")}
          </Note>
        ) : null}
        <Souci>{message(souci)}</Souci>
        <BoutonLien variante="y" grand bloc href={jeu}>
          {t("commencer")}
        </BoutonLien>
      </Carte>
    </CoqueEleve>
  );
}
