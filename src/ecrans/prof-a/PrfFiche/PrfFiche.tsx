"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { noterEleve } from "@/server/actions/prof-a";
import { Barre, Bouton, BoutonLien, Carte, Colonnes, EntetePage, Formulaire, Grille, Lien, Note, Statistique, Texte, Titre, ZoneTexte } from "@/ui";
import { CoqueProf, useNotion, type Notion, type Prof } from "../commun";
import partage from "../commun.module.css";

export type Fiche = {
  id: string;
  nom: string;
  classe: { id: string; nom: string };
  semaine: string;
  minutes: number;
  defis: { faits: number; total: number; retard: number };
  progres: { notion: Notion; ecart: number; depuis: string } | null;
  notions: { notion: Notion; score: number }[];
  erreur: { texte: string; exemple: string } | null;
  aTravailler: Notion | null;
  note: string;
  genre: "f" | "m" | "x";
  /** Faux : le parent refuse le partage des progrès. */
  partage: boolean;
};

const couleur = (n: number) => (n >= 75 ? "vert" : n >= 50 ? "bleu" : "ambre");

export function PrfFiche({ prof, fiche: f }: { prof: Prof; fiche: Fiche }) {
  const t = useTranslations("prof-a.PrfFiche");
  const c = useTranslations("prof-a.commun");
  const notion = useNotion();
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(noterEleve);
  const [note, setNote] = useState(f.note);
  return (
    <CoqueProf prof={prof} actif="Suivi">
      <EntetePage retour={<Lien href={`${route("Suivi")}?classe=${f.classe.id}`}>{t("retour")}</Lien>} titre={f.nom} sousTitre={t("sousTitre", { classe: f.classe.nom, date: f.semaine })} />
      <Grille min={190}>
        {f.partage ? <Statistique nom={t("temps")} valeur={t("duree", { h: Math.floor(f.minutes / 60), min: String(f.minutes % 60).padStart(f.minutes < 60 ? 1 : 2, "0") })} detail={t("cetteSemaine")} /> : null}
        <Statistique nom={t("defisFaits")} valeur={t("sur", { faits: f.defis.faits, total: f.defis.total })} detail={t("enRetard", { n: f.defis.retard })} />
        {f.progres ? <Statistique nom={f.progres.notion.nom} valeur={t("progres", { n: f.progres.ecart })} detail={t("depuis", { mois: f.progres.depuis })} /> : null}
      </Grille>
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("parNotion")}</Titre>
            {!f.partage ? (
              <Note>{t("sansPartage")}</Note>
            ) : f.notions.length ? (
              f.notions.map((n) => (
                <div key={n.notion.slug}>
                  <div className={partage.mesure}>
                    <strong>{n.notion.nom}</strong>
                    <span>{c("pourcent", { n: n.score })}</span>
                  </div>
                  <Barre valeur={n.score} couleur={couleur(n.score)} />
                </div>
              ))
            ) : (
              <Texte>{t("aucuneNotion")}</Texte>
            )}
            {f.erreur ? (
              <Note ton="attente" icone="attention">
                {t("erreur", { erreur: f.erreur.texte, exemple: f.erreur.exemple || "aucun" })}
              </Note>
            ) : null}
            <BoutonLien href={`${route("PrfDefi")}?classe=${f.classe.id}&eleve=${f.id}${f.aTravailler ? `&notion=${f.aTravailler.slug}` : ""}`}>
              {f.aTravailler ? t("donnerUnJeu", { notion: notion(f.aTravailler) }) : t("donnerUnDefi")}
            </BoutonLien>
          </Carte>
        }
        etroite={
          <>
            <Carte>
              <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
                <input type="hidden" name="eleve" value={f.id} />
                <Titre niveau={2}>{t("notePrivee")}</Titre>
                <ZoneTexte etiquette={t("visibleParVous", { genre: f.genre })} hauteur={90} name="note" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
                <Bouton type="submit" variante="s" enCours={enCours}>
                  {t("enregistrer")}
                </Bouton>
                {donnees ? (
                  <Note ton="reussite" annonce>
                    {t("enregistree")}
                  </Note>
                ) : null}
                <Souci>{message(reponse)}</Souci>
              </Formulaire>
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("actions")}</Titre>
              <BoutonLien variante="s" bloc href={`${route("PrfMessages")}?eleve=${f.id}`}>
                {t("ecrireAuParent")}
              </BoutonLien>
              <BoutonLien variante="s" bloc href={`${route("PrfExport", { id: f.id })}?type=bilan`}>
                {t("exporter")}
              </BoutonLien>
              <BoutonLien variante="s" bloc href={`${route("PrfCartes", { id: f.classe.id })}?eleve=${f.id}`}>
                {t("reimprimer")}
              </BoutonLien>
            </Carte>
          </>
        }
      />
    </CoqueProf>
  );
}
