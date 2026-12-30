"use client";

import { useTranslations } from "next-intl";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { relancerDefi } from "@/server/actions/prof-a";
import { Avatar, Bouton, BoutonLien, Carte, Colonnes, EntetePage, Etiquette, Formulaire, Grille, Icone, Lien, Ligne, Note, Rang, Statistique, Texte, Titre, TitreDetail } from "@/ui";
import { CoqueProf, type Prof } from "../commun";

export type Resultats = {
  id: string;
  titre: string;
  classe: { id: string; nom: string };
  faits: number;
  total: number;
  moyenne: number | null;
  minutes: number | null;
  /** Élèves sous 50 %. */
  sousMoitie: number;
  questions: { id: string; texte: string; juste: number; detail: { cle: "ontMis"; n: number; reponse: string } | { cle: "ontHesite"; n: number } | { cle: "bienCompris" } }[];
  idee: string | null;
  aAider: { id: string; nom: string; initiales: string }[];
  retard: number;
  /** Vraie route : défi ouvert ou programmé, qu'on peut encore modifier. */
  modifiable?: boolean;
  tableau?: { position: number; estimation: "presque_tous" | "moitie" | "peu" }[];
  travaux?: { nombre: number; premier: string | null } | null;
};

const ton = (n: number) => (n < 50 ? "alerte" : n < 90 ? "attente" : "reussite");

export function PrfResultats({ prof, resultats: r }: { prof: Prof; resultats: Resultats }) {
  const t = useTranslations("prof-a.PrfResultats");
  const c = useTranslations("prof-a.commun");
  const tableau = useTranslations("prof-a.PrfDirect");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(relancerDefi);
  return (
    <CoqueProf prof={prof} actif="PrfDefis">
      <EntetePage retour={<Lien href={route("PrfDefis")}>{c("retourLesDefis")}</Lien>} titre={r.titre} sousTitre={t("sousTitre", { classe: r.classe.nom, faits: r.faits, total: r.total })}>
        <BoutonLien variante="s" href={`${route("PrfExport", { id: r.id })}?type=resultats`}>
          <Icone nom="telecharger" />
          {t("exporter")}
        </BoutonLien>
      </EntetePage>
      {r.moyenne === null ? null : (
        <Grille min={180}>
          <Statistique nom={t("moyenne")} valeur={c("pourcent", { n: r.moyenne })} />
          {r.minutes === null ? null : <Statistique nom={t("temps")} valeur={t("minutes", { n: r.minutes })} />}
          <Statistique nom={t("aAider")} valeur={String(r.sousMoitie)} detail={t("sous50")} attention={r.sousMoitie > 0} />
        </Grille>
      )}
      <Colonnes
        large={
          <>
            {r.travaux ? (
              <Carte>
                <Titre niveau={2}>{t("travaux", { n: r.travaux.nombre })}</Titre>
                {r.travaux.premier ? <BoutonLien href={route("PrfCorrection", { id: r.travaux.premier })}>{t("corriger")}</BoutonLien> : null}
              </Carte>
            ) : (
              <Carte>
                <Titre niveau={2}>{t("plusRatees")}</Titre>
                {r.questions.length ? (
                  <div>
                    {r.questions.map((q, i) => (
                      <Ligne key={q.id} premiere={i === 0} droite={<Etiquette ton={ton(q.juste)}>{t("juste", { n: q.juste })}</Etiquette>}>
                        <TitreDetail titre={q.texte} detail={q.detail.cle === "ontMis" ? t("ontMis", q.detail) : q.detail.cle === "ontHesite" ? t("ontHesite", q.detail) : t("bienCompris")} />
                      </Ligne>
                    ))}
                  </div>
                ) : (
                  <Texte>{t("aucuneQuestion")}</Texte>
                )}
                {r.idee ? <Note icone="etincelle">{t("idee", { idee: r.idee })}</Note> : null}
              </Carte>
            )}
            {r.tableau?.length ? (
              <Carte>
                <Titre niveau={2}>{t("auTableau")}</Titre>
                <div>
                  {r.tableau.map((x, i) => (
                    <Ligne key={x.position} premiere={i === 0}>
                      {t("auTableauDetail", { n: x.position, estimation: tableau(x.estimation) })}
                    </Ligne>
                  ))}
                </div>
              </Carte>
            ) : null}
          </>
        }
        etroite={
          <Carte>
            <Titre niveau={2}>{t("elevesAAider")}</Titre>
            {r.aAider.length ? (
              <div>
                {r.aAider.map((e, i) => (
                  <Ligne
                    key={e.id}
                    premiere={i === 0}
                    droite={
                      <Lien href={route("PrfFiche", { id: e.id })} aria-label={t("ficheDe", { eleve: e.nom })}>
                        {t("fiche")}
                      </Lien>
                    }
                  >
                    <Rang uneLigne>
                      <Avatar initiales={e.initiales} taille={42} />
                      {e.nom}
                    </Rang>
                  </Ligne>
                ))}
              </div>
            ) : (
              <Texte>{t("personne")}</Texte>
            )}
            {r.aAider.length ? (
              <BoutonLien variante="y" bloc href={`${route("PrfDefi")}?classe=${r.classe.id}&aider=${r.id}`}>
                {t("plusSimple")}
              </BoutonLien>
            ) : null}
            {r.retard > 0 ? (
              <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
                <input type="hidden" name="defi" value={r.id} />
                <Bouton type="submit" variante="s" bloc enCours={enCours} disabled={donnees !== null}>
                  {r.retard === 1 ? t("relancerUn") : t("relancer", { n: r.retard })}
                </Bouton>
                {donnees ? (
                  <Note ton="reussite" annonce>
                    {t("relances", { n: donnees.envoyes })}
                  </Note>
                ) : null}
                <Souci>{message(reponse)}</Souci>
              </Formulaire>
            ) : null}
            {r.modifiable ? <Lien href={`${route("PrfDefi")}?defi=${r.id}`}>{t("modifier")}</Lien> : null}
          </Carte>
        }
      />
    </CoqueProf>
  );
}
