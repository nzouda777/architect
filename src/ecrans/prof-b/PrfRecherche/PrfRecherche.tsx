"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { CLE_RECHERCHE } from "@/ecrans/prof-a/contrats";
import type { Reponse } from "@/server/acces/cadre";
import { chercherPartout } from "@/server/actions/prof-b";
import { Bouton, BoutonLien, Carte, Champ, ChoixSegmente, EntetePage, Formulaire, Ligne, Rang, Texte, Titre, TitreDetail } from "@/ui";
import css from "./PrfRecherche.module.css";

export const TYPES = ["tout", "jeux", "eleves", "cours", "aide"] as const;
export type TypeRecherche = (typeof TYPES)[number];
export type Resultat = { cle: string; type: Exclude<TypeRecherche, "tout">; titre: string; detail: string; href: string; geste: "donner" | "ouvrir" | "voir" | "lire" };
/** `parType` : tous les résultats. « Tout » montre les meilleurs de chaque type, `total` les compte tous. */
export type Resultats = { mots: string; total: number; resultats: Resultat[] };

const MEILLEURS = 3;

export function PrfRecherche({ prof, depart, exemple }: { prof: Prof; depart: Resultats | null; /** Maquette : les lignes sont montrées telles quelles. */ exemple?: boolean }) {
  const t = useTranslations("prof-b.PrfRecherche");
  const message = useMessage();
  const [mots, setMots] = useState(depart?.mots ?? "");
  const [lu, setLu] = useState(depart);
  const [type, setType] = useState<TypeRecherche>("tout");
  const [court, setCourt] = useState(false);
  const [reponse, setReponse] = useState<Reponse<Resultats> | null>(null);
  const [enCours, lancer] = useTransition();
  const parti = useRef(false);

  const lire = async (utile: string) => {
    const r = await chercherPartout({ mots: utile });
    setReponse(r);
    if (r.etat === "ok") setLu(r.donnees);
  };
  const chercher = (q: string) => {
    const utile = q.trim();
    setCourt(utile.length < 2);
    if (utile.length >= 2) lancer(() => lire(utile));
  };
  // Ce qui a été tapé sur une autre page arrive ici sans passer par l'adresse : ce peut être un nom d'élève.
  useEffect(() => {
    if (parti.current || depart) return;
    parti.current = true;
    const venu = window.sessionStorage.getItem(CLE_RECHERCHE);
    window.sessionStorage.removeItem(CLE_RECHERCHE);
    const utile = venu?.trim().slice(0, 80) ?? "";
    if (!utile) return;
    lancer(async () => {
      setMots(utile);
      if (utile.length >= 2) await lire(utile);
    });
  }, [depart]);

  const tous = lu?.resultats ?? [];
  const visibles = exemple ? tous : type === "tout" ? TYPES.flatMap((x) => tous.filter((r) => r.type === x).slice(0, MEILLEURS)) : tous.filter((r) => r.type === type);
  const nombre = exemple || type === "tout" ? (lu?.total ?? 0) : visibles.length;
  return (
    <CoqueProf prof={prof}>
      <EntetePage titre={lu ? t("resultats", { mots: lu.mots }) : t("titre")} sousTitre={<span role="status">{lu ? t("nombre", { n: nombre }) : t("sousTitreVide")}</span>} />
      <Formulaire
        noValidate
        className={form.form}
        onSubmit={(e) => {
          e.preventDefault();
          chercher(mots);
        }}
      >
        <Rang aligner="bas">
          <Champ className={css.champ} etiquette={t("chercher")} maxLength={80} autoComplete="off" value={mots} onChange={(e) => setMots(e.target.value)} erreur={court ? t("court") : undefined} />
          <Bouton type="submit" enCours={enCours}>
            {t("chercher")}
          </Bouton>
        </Rang>
      </Formulaire>
      <ChoixSegmente etiquette={t("type")} valeur={type} onChange={setType} options={TYPES.map((x) => ({ valeur: x, texte: t(x) }))} />
      <Souci>{message(reponse)}</Souci>
      {visibles.length ? (
        <Carte>
          <div>
            {visibles.map((r, i) => (
              <Ligne
                key={r.cle}
                premiere={i === 0}
                droite={
                  <BoutonLien variante={r.geste === "donner" ? "p" : "s"} href={r.href} aria-label={`${t(r.geste)} : ${r.titre}`}>
                    {t(r.geste)}
                  </BoutonLien>
                }
              >
                <TitreDetail titre={r.titre} detail={r.detail} />
              </Ligne>
            ))}
          </div>
        </Carte>
      ) : lu ? (
        <Carte>
          <Titre niveau={2}>{t("rien")}</Titre>
          <Texte taille={16}>{t("rienTexte")}</Texte>
        </Carte>
      ) : null}
    </CoqueProf>
  );
}
