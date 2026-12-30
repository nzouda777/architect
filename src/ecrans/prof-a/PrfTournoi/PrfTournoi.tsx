"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { lancerTournoi } from "@/server/actions/prof-a";
import { Bouton, BoutonLien, Carte, Champ, ChoixCartes, Colonnes, EntetePage, Formulaire, Lien, Liste, Note, Rang, Texte, Titre } from "@/ui";
import { ChoixClasse, CoqueProf, type ClasseCourte, type Prof } from "../commun";
import css from "../PrfDefi/PrfDefi.module.css";

const AFFICHAGES = ["trois_premiers", "equipes", "aucun"] as const;
type Affichage = (typeof AFFICHAGES)[number];
export type TournoiVue = {
  classes: readonly ClasseCourte[];
  classe: ClasseCourte;
  jeux: readonly { id: string; nom: string }[];
  debut: string;
  fin: string;
  participants: number;
  autres: number;
  arrete?: boolean;
};

export function PrfTournoi({ prof, vue: v }: { prof: Prof; vue: TournoiVue }) {
  const t = useTranslations("prof-a.PrfTournoi");
  const c = useTranslations("prof-a.commun");
  const defi = useTranslations("prof-a.PrfDefi");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(lancerTournoi);
  const [jeu, setJeu] = useState(v.jeux[0]?.id ?? "");
  const [debut, setDebut] = useState(v.debut);
  const [fin, setFin] = useState(v.fin);
  const [affichage, setAffichage] = useState<Affichage>("equipes");
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const dates = (x: string | undefined, sinon: "erreurDebut" | "erreurFin") => (x === undefined ? undefined : t(x === "erreurPasse" ? "erreurPasse" : sinon));
  return (
    <CoqueProf prof={prof} actif="PrfDefis">
      <EntetePage retour={<Lien href={route("PrfDefis")}>{c("retourLesDefis")}</Lien>} titre={t("titre", { classe: v.classe.nom })} sousTitre={t("sousTitre")} />
      <ChoixClasse classes={v.classes} actuelle={v.classe.id} vers={(id) => `${route("PrfTournoi")}?classe=${id}`} />
      <Colonnes
        large={
          <Carte>
            <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
              <input type="hidden" name="classe" value={v.classe.id} />
              <input type="hidden" name="affichage" value={affichage} />
              {v.jeux.length ? (
                <Liste etiquette={t("leJeu")} name="jeu" value={jeu} onChange={(e) => setJeu(e.target.value)} erreur={champs.jeu || donnees?.etat === "jeu" ? defi("erreurJeu") : undefined}>
                  {v.jeux.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nom}
                    </option>
                  ))}
                </Liste>
              ) : (
                <Note ton="attente">
                  {t("aucunJeu")} <Lien href={route("PrfBiblio")}>{defi("voirLaBibliotheque")}</Lien>
                </Note>
              )}
              <Rang aligner="bas">
                <Champ etiquette={t("commenceLe")} className={css.date} name="debut" autoComplete="off" maxLength={60} required value={debut} onChange={(e) => setDebut(e.target.value)} erreur={dates(champs.debut, "erreurDebut")} />
                <Champ etiquette={t("finitLe")} className={css.date} name="fin" autoComplete="off" maxLength={60} required value={fin} onChange={(e) => setFin(e.target.value)} erreur={dates(champs.fin, "erreurFin")} />
              </Rang>
              <Titre niveau={3}>{t("ceQuiSAffiche")}</Titre>
              <ChoixCartes min={190} etiquette={t("affichage")} options={AFFICHAGES.map((valeur) => ({ valeur, texte: t(valeur), detail: t(`${valeur}Detail`) }))} valeur={affichage} onChange={setAffichage} />
              <Bouton type="submit" variante="y" grand enCours={enCours} disabled={!jeu || v.arrete}>
                {t("lancer")}
              </Bouton>
              <Souci>
                {v.arrete || donnees?.etat === "arrete" ? t("arrete") : donnees?.etat === "personne" ? t("erreurPersonne") : champs.debut || champs.fin || champs.jeu ? null : message(reponse)}
              </Souci>
            </Formulaire>
          </Carte>
        }
        etroite={
          <Carte fond="creme">
            <Titre niveau={2}>{t("quiParticipe")}</Titre>
            <Texte taille={16}>{t("participants", { n: v.participants, autres: v.autres })}</Texte>
            <BoutonLien variante="s" href={route("PrfEleves", { id: v.classe.id })}>
              {t("voirLesAccords")}
            </BoutonLien>
          </Carte>
        }
      />
    </CoqueProf>
  );
}
