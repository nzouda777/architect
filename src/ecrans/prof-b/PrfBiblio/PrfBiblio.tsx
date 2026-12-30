"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { chercherBiblio } from "@/server/actions/prof-b";
import { Bouton, BoutonLien, Carte, Champ, cx, EntetePage, Icone, Lien, Liste, Note, Rang, Texte, Titre, type NomIcone } from "@/ui";
import commun from "../commun.module.css";
import { MATIERES, type Matiere, type Modele } from "../contrats";
import css from "./PrfBiblio.module.css";

/** Rien d'autre ne part au navigateur : ni compte, ni courriel de l'auteur, même quand la signature est « Anonyme ». */
export type JeuBiblio = { id: string; titre: string; modele: Modele; sujet: string; auteur: string };
export type Biblio = { jeux: JeuBiblio[]; total: number };
export type Filtre = { mots: string; annee: string; matiere: Matiere | "" };
export type BiblioVue = {
  biblio: Biblio;
  filtre: Filtre;
  /** Vraie route : un jeu vient de partir, et l'état de mes partages. */
  envoye?: boolean;
  miens?: { attente: number; aCorriger: { id: string; titre: string }[] };
};

const BANDEAUX: Record<Modele, [NomIcone, string | undefined]> = {
  mots: ["manette", css.vert],
  tri: ["graphique", css.lac],
  frise: ["horloge", css.rouge],
  bingo: ["etoile", css.brique],
  trous: ["livre", css.marine],
  enquete: ["loupe", css.nuit],
  quiz: ["question", css.ambre],
  paires: ["groupe", css.vert],
  lettres: ["manette", css.lac],
  cartes: ["livre", css.ciel],
  phrase: ["livre", css.brique],
  carte: ["drapeau", css.ciel],
  calcul: ["graphique", css.nuit],
};
/** Les choix de la maquette. La vraie route les offre tous. */
const ANNEES = ["4", "3", "5"];
const TOUTES_ANNEES = ["1", "2", "3", "4", "5", "6"];

export function PrfBiblio({ prof, vue: v }: { prof: Prof; vue: BiblioVue }) {
  const t = useTranslations("prof-b.PrfBiblio");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const [filtre, setFiltre] = useState(v.filtre);
  const [biblio, setBiblio] = useState(v.biblio);
  const [reponse, setReponse] = useState<Reponse<Biblio> | null>(null);
  const [annonce, setAnnonce] = useState("");
  const [enCours, lancer] = useTransition();
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tour = useRef(0);
  useEffect(() => () => clearTimeout(attente.current), []);

  const lire = (f: Filtre, depuis = 0) => {
    const mien = ++tour.current;
    lancer(async () => {
      const r = await chercherBiblio({ ...f, depuis });
      // Une réponse en retard ne remplace pas la dernière.
      if (mien !== tour.current) return;
      setReponse(r);
      if (r.etat !== "ok") return;
      setBiblio((b) => ({ ...r.donnees, jeux: depuis ? [...b.jeux, ...r.donnees.jeux] : r.donnees.jeux }));
      setAnnonce(t("trouves", { n: r.donnees.total }));
    });
  };
  const changer = (un: Partial<Filtre>, delai: number) => {
    const f = { ...filtre, ...un };
    setFiltre(f);
    clearTimeout(attente.current);
    attente.current = setTimeout(() => lire(f), delai);
  };

  return (
    <CoqueProf prof={prof} actif="PrfBiblio">
      <EntetePage titre={t("titre")} sousTitre={t("sousTitre")}>
        <BoutonLien variante="s" href={route("PrfPartage")}>
          {t("partager")}
        </BoutonLien>
      </EntetePage>
      {v.envoye ? (
        <Note ton="reussite" annonce>
          {t("envoye")}
        </Note>
      ) : v.miens?.attente ? (
        <Note icone="horloge">{t("enRelecture", { n: v.miens.attente })}</Note>
      ) : null}
      {v.miens?.aCorriger.map((j) => (
        <Note key={j.id} ton="attente">
          {t("aCorriger", { titre: j.titre })} <Lien href={`${route("PrfPartage")}?jeu=${j.id}`}>{t("corriger")}</Lien>
        </Note>
      ))}
      <Rang aligner="bas">
        <Champ className={css.chercher} etiquette={t("chercher")} maxLength={60} autoComplete="off" value={filtre.mots} onChange={(e) => changer({ mots: e.target.value }, 300)} />
        <Liste className={css.filtre} etiquette={t("annee")} value={filtre.annee} onChange={(e) => changer({ annee: e.target.value }, 0)}>
          {(v.miens ? TOUTES_ANNEES : ANNEES).map((a) => (
            <option key={a} value={a}>
              {c("annee", { n: Number(a) })}
            </option>
          ))}
          {v.miens ? <option value="">{t("toutes")}</option> : null}
        </Liste>
        <Liste className={css.filtre} etiquette={t("matiere")} value={filtre.matiere} onChange={(e) => changer({ matiere: e.target.value as Filtre["matiere"] }, 0)}>
          <option value="">{t("toutes")}</option>
          {(v.miens ? MATIERES : MATIERES.slice(0, 2)).map((m) => (
            <option key={m} value={m}>
              {c("matiere", { m })}
            </option>
          ))}
        </Liste>
      </Rang>
      <p role="status" className={css.annonce} hidden={!annonce}>
        {annonce}
      </p>
      <Souci>{message(reponse)}</Souci>
      {biblio.jeux.length ? (
        <div className={cx(commun.g270, enCours && css.attend)}>
          {biblio.jeux.map((j) => {
            const [icone, fond] = BANDEAUX[j.modele];
            return (
              <Carte key={j.id}>
                <div className={cx(css.bandeau, fond)}>
                  <Icone nom={icone} taille={46} />
                </div>
                <h3 className={commun.titre21}>{j.titre}</h3>
                <Texte taille={15} gris>
                  {j.sujet}
                  <br />
                  {t("par", { auteur: j.auteur })}
                </Texte>
                <Rang>
                  <BoutonLien variante="s" href={route("PrfDirect", { id: j.id })} aria-label={t("essayerJeu", { titre: j.titre })}>
                    {c("essayer")}
                  </BoutonLien>
                  <BoutonLien href={`${route("PrfDefi")}?jeu=${j.id}`} aria-label={t("donnerJeu", { titre: j.titre })}>
                    {c("donner")}
                  </BoutonLien>
                  {v.miens ? (
                    <Lien href={route("PrfExport", { id: j.id })} aria-label={t("exporterJeu", { titre: j.titre })}>
                      {c("exporter")}
                    </Lien>
                  ) : null}
                </Rang>
              </Carte>
            );
          })}
        </div>
      ) : (
        <Carte>
          <Titre niveau={2}>{t("aucun")}</Titre>
          <Texte taille={16}>{t("aucunTexte")}</Texte>
          <Rang>
            <BoutonLien variante="s" href={route("Studio")}>
              {t("creer")}
            </BoutonLien>
          </Rang>
        </Carte>
      )}
      {biblio.total > biblio.jeux.length && biblio.jeux.length ? (
        <Rang>
          <Bouton variante="s" enCours={enCours} onClick={() => lire(filtre, biblio.jeux.length)}>
            {t("suite")}
          </Bouton>
        </Rang>
      ) : null}
    </CoqueProf>
  );
}
