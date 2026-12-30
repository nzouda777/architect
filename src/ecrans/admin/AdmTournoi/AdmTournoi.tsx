"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { creerTournoiPublic } from "@/server/actions/administration-b";
import { Bouton, Carte, Case, Champ, ChoixCartes, ChoixSegmente, Colonnes, CoqueEspace, EntetePage, Formulaire, Lien, Liste, Note, Rang, Titre } from "@/ui";
import type { PropsCadre } from "../types";
import css from "./AdmTournoi.module.css";
import { ANNEES_TOURNOI, NOM_MAX, type DonneesTournoi } from "./annees";

const CONTROLES = ["pseudos", "ligues", "parties", "grille", "personne"] as const;

/** `nom` : seulement dans la maquette, qui ne demande pas le jeu. */
export function AdmTournoi({ utilisateur, visibles, depart, jeux, nom: exemple }: PropsCadre & DonneesTournoi & { nom?: string }) {
  const t = useTranslations("admin.AdmTournoi");
  const message = useMessage();
  const [annee, setAnnee] = useState(depart.annee);
  const [recompense, setRecompense] = useState<"badge" | "bourse">("badge");
  const possibles = jeux.filter((j) => j.annee === null || String(j.annee) === annee);
  const [voulu, setVoulu] = useState("");
  const jeu = possibles.find((j) => j.id === voulu) ?? possibles[0];
  /** `null` : le nom proposé suit le jeu choisi. */
  const [nom, setNom] = useState<string | null>(exemple ?? null);
  const [debut, setDebut] = useState(depart.debut);
  const [finale, setFinale] = useState(depart.finale);
  const [rappel, setRappel] = useState(false);
  const [reponse, setReponse] = useState<Reponse<{ etat: "avis" | "jeu" }> | null>(null);
  const [enCours, demarrer] = useTransition();
  const propose = jeu ? t("nomPropose", { voyelle: /^[aeiouyh]/.test(depart.mois) ? "oui" : "non", mois: depart.mois, jeu: jeu.nom }).slice(0, NOM_MAX) : "";
  const faux = reponse?.etat === "invalide" ? reponse.champs : {};
  const refus = reponse?.etat === "ok" ? reponse.donnees?.etat : null;
  const connus = ["nom", "debut", "finale", "jeu"].some((c) => c in faux);
  const montrerJeux = exemple === undefined;
  return (
    <CoqueEspace espace="administration" actif="AdminTournois" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminTournois")}>{t("retour")}</Lien>} titre={t("titre")} />
      <Colonnes
        large={
          <Carte>
            <Formulaire
              noValidate
              className={css.form}
              onSubmit={(e) => {
                e.preventDefault();
                // Une bourse ne se programme pas : Entrée dans un champ ne contourne pas le bouton absent.
                if (recompense === "bourse") return;
                demarrer(async () => setReponse(await creerTournoiPublic({ nom: nom ?? propose, annee, jeu: jeu?.id ?? "", debut, finale, recompense })));
              }}
            >
              <Champ etiquette={t("nom")} name="nom" maxLength={NOM_MAX} autoComplete="off" value={nom ?? propose} onChange={(e) => setNom(e.target.value)} erreur={"nom" in faux ? t("erreurs.nom") : undefined} />
              {montrerJeux ? (
                possibles.length ? (
                  <Liste etiquette={t("jeu")} name="jeu" value={jeu?.id ?? ""} onChange={(e) => setVoulu(e.target.value)} erreur={"jeu" in faux || refus === "jeu" ? t("erreurs.jeu") : undefined}>
                    {possibles.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.nom}
                      </option>
                    ))}
                  </Liste>
                ) : (
                  <Note ton="attente">{t("sansJeu")}</Note>
                )
              ) : null}
              <Titre niveau={3}>{t("pourQui")}</Titre>
              <ChoixSegmente etiquette={t("annee")} options={ANNEES_TOURNOI.map((n) => ({ valeur: n, texte: t("nieme", { n }) }))} valeur={annee} onChange={setAnnee} />
              <Rang>
                <Champ etiquette={t("debut")} className={css.date} name="debut" autoComplete="off" value={debut} onChange={(e) => setDebut(e.target.value)} erreur={"debut" in faux ? t(faux.debut === "passe" ? "erreurs.passe" : "erreurs.date") : undefined} />
                <Champ etiquette={t("finale")} className={css.date} name="finale" autoComplete="off" value={finale} onChange={(e) => setFinale(e.target.value)} erreur={"finale" in faux ? t(faux.finale === "ordre" ? "erreurs.ordre" : faux.finale === "loin" ? "erreurs.loin" : "erreurs.date") : undefined} />
              </Rang>
              <Titre niveau={3}>{t("recompense")}</Titre>
              <ChoixCartes
                min={200}
                etiquette={t("recompense")}
                options={[
                  { valeur: "badge", texte: t("badge"), detail: t("badgeDetail") },
                  { valeur: "bourse", texte: t("bourse"), detail: t("bourseDetail") },
                ]}
                valeur={recompense}
                onChange={setRecompense}
              />
              {recompense === "bourse" || refus === "avis" ? (
                <Note ton="alerte" icone="attention" annonce>
                  <strong>{t("impossible")}</strong> {t("avis")}
                </Note>
              ) : null}
              <Souci>{connus ? null : message(reponse)}</Souci>
              {recompense === "badge" ? (
                <Bouton type="submit" variante="y" grand className={css.envoi} enCours={enCours} disabled={montrerJeux && !jeu}>
                  {t("programmer")}
                </Bouton>
              ) : null}
            </Formulaire>
          </Carte>
        }
        etroite={
          <Carte>
            <Titre niveau={2}>{t("controles")}</Titre>
            {CONTROLES.map((c) => (
              // Toujours en service : la case le dit, elle ne les coupe pas.
              <Case key={c} actif onChange={() => setRappel(true)}>
                {t(`controle.${c}`)}
              </Case>
            ))}
            {rappel ? <Note annonce>{t("toujours")}</Note> : null}
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
