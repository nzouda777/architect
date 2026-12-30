"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { relireContenu } from "@/server/actions/administration-b";
import { Bouton, BoutonLien, Carte, Case, Colonnes, CoqueEspace, EntetePage, Etiquette, Formulaire, Lien, Note, Tableau, Texte, Titre, ZoneTexte, type Ton } from "@/ui";
import type { PropsCadre } from "../types";
import css from "./AdmRelecture.module.css";
import { AVIS, COMMENTAIRE_MAX, CONTROLES, DECISIONS, type Avis, type Controle, type Decision } from "./avis";

export interface DonneesRelecture {
  id: string;
  titre: string;
  /** « Partagé par Julie B., 4e année, français ». La signature choisie par l'auteur, jamais son nom complet. */
  partage: string;
  but: string | null;
  /** Mots cachés : « Mot » et « Indice ». Sinon « Question » et « Réponse ». */
  mots: boolean;
  nombre: number;
  annee: number | null;
  lignes: { un: string; deux: string; plus?: string[] }[];
  /** Les étals d'un tri, les cases d'un bingo. */
  commun?: string[];
  jouer: string;
  /** Heure de la demande lue : une demande renvoyée depuis n'est pas décidée sans être relue. */
  vu: string;
  signalements: string[];
  /** Partagé par la personne connectée : quelqu'un d'autre décide. */
  sienne: boolean;
  /** Déjà dans la bibliothèque. */
  publie: boolean;
  /** Rempli : il n'y a plus rien à décider. */
  decide: { decision: Decision | null; par: string; le: string; commentaire: string | null } | null;
}
/** Ce que la maquette montre déjà rempli. Un vrai contenu s'ouvre toujours sans avis et sans case cochée. */
type Depart = { avis: Avis[]; controles: boolean; commentaire: string };

const TONS: Record<Avis, Ton> = { exact: "reussite", vague: "attente", difficile: "attente", faux: "alerte" };
type Retour = { etat: "fait"; decision: Decision } | { etat: "deja"; par: string } | { etat: "change" | "sienne" | "incomplet" | "vide" };

export function AdmRelecture({ utilisateur, visibles, depart, ...c }: PropsCadre & DonneesRelecture & { depart?: Depart }) {
  const t = useTranslations("admin.AdmRelecture");
  const router = useRouter();
  const message = useMessage();
  const [avis, setAvis] = useState<Record<string, Avis>>(() => Object.fromEntries((depart?.avis ?? []).map((a, i) => [String(i + 1), a])));
  const [controles, setControles] = useState<Record<Controle, boolean>>(() => Object.fromEntries(CONTROLES.map((k) => [k, depart?.controles ?? false])) as Record<Controle, boolean>);
  const [commentaire, setCommentaire] = useState(depart?.commentaire ?? "");
  const [reponse, setReponse] = useState<Reponse<Retour> | null>(null);
  const [voulue, setVoulue] = useState<Decision | null>(null);
  const [enCours, demarrer] = useTransition();
  const envoyer = (decision: Decision) => {
    setVoulue(decision);
    demarrer(async () => {
      const r = await relireContenu({ contenu: c.id, decision, controles, avis, commentaire, vu: c.vu });
      setReponse(r);
      if (r.etat === "ok" && r.donnees.etat !== "incomplet") router.refresh();
    });
  };
  const d = reponse?.etat === "ok" ? reponse.donnees : null;
  const sansCommentaire = reponse?.etat === "invalide" && "commentaire" in reponse.champs;
  const souci = d ? (d.etat === "fait" ? null : d.etat === "deja" ? t("deja", { par: d.par }) : t(d.etat)) : sansCommentaire ? null : message(reponse);
  const ferme = c.decide !== null || c.sienne;
  return (
    <CoqueEspace espace="administration" actif="AdminContenus" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminContenus")}>{t("retour")}</Lien>} titre={t("titre", { titre: c.titre })} sousTitre={c.partage} />
      <Colonnes
        large={
          <Carte>
            {c.signalements.map((raison, i) => (
              <Note key={i} ton="alerte">
                <strong>{t("signale")}</strong> {raison}
              </Note>
            ))}
            {c.but ? <Texte taille={16}>{t("but", { but: c.but })}</Texte> : null}
            <Titre niveau={2}>{t(c.mots ? "mots" : "questions", { n: c.nombre })}</Titre>
            {c.lignes.length ? (
              <Tableau legende={t(c.mots ? "mots" : "questions", { n: c.nombre })} entetes={[t(c.mots ? "mot" : "question"), t(c.mots ? "indice" : "reponse"), t("avis")]}>
                {c.lignes.map((x, i) => {
                  const a = avis[String(i + 1)];
                  const etiquette = <Etiquette ton={a ? TONS[a] : "neutre"}>{t(a ? `avisDe.${a}` : "aLire")}</Etiquette>;
                  return (
                    <tr key={i}>
                      <th scope="row">{x.un}</th>
                      <td>
                        {x.deux}
                        {x.plus?.map((p, j) => (
                          <div key={j} className={css.plus}>
                            {p}
                          </div>
                        ))}
                      </td>
                      <td>
                        {depart || ferme ? (
                          ferme ? null : etiquette
                        ) : (
                          <span className={css.avis}>
                            {etiquette}
                            <select
                              aria-label={t("avisSur", { ligne: x.un })}
                              className={css.choix}
                              value={a ?? ""}
                              onChange={(e) => {
                                const v = AVIS.find((y) => y === e.target.value);
                                const autres = Object.entries(avis).filter(([n]) => n !== String(i + 1));
                                setAvis(Object.fromEntries(v ? [...autres, [String(i + 1), v]] : autres));
                              }}
                            >
                              <option value="">{t("aLire")}</option>
                              {AVIS.map((y) => (
                                <option key={y} value={y}>
                                  {t(`avisDe.${y}`)}
                                </option>
                              ))}
                            </select>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </Tableau>
            ) : (
              <Texte>{t("vide")}</Texte>
            )}
            {c.commun?.length ? <Texte taille={16}>{t("commun", { liste: c.commun.join(", ") })}</Texte> : null}
            <BoutonLien variante="s" href={c.jouer}>
              {t("jouer")}
            </BoutonLien>
          </Carte>
        }
        etroite={
          <Carte>
            <Titre niveau={2}>{t(ferme ? "decision" : "votreDecision")}</Titre>
            {d?.etat === "fait" ? (
              <Note ton="reussite" annonce>
                {t(`fait.${d.decision}`)}
              </Note>
            ) : null}
            <Souci>{souci}</Souci>
            {c.decide ? (
              <>
                <Texte>{c.decide.decision ? t(`decide.${c.decide.decision}`, { par: c.decide.par, le: c.decide.le }) : t("rienADecider")}</Texte>
                {c.decide.commentaire ? <Texte className={css.commentaire}>{t("commentaireDe", { texte: c.decide.commentaire })}</Texte> : null}
              </>
            ) : c.sienne ? (
              <Texte>{t("sienne")}</Texte>
            ) : (
              <Formulaire
                noValidate
                className={css.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  const bouton = (e.nativeEvent as SubmitEvent).submitter;
                  const decision = DECISIONS.find((x) => bouton instanceof HTMLButtonElement && x === bouton.value);
                  if (decision) envoyer(decision);
                }}
              >
                {CONTROLES.map((k) => (
                  <Case key={k} actif={controles[k]} onChange={(v) => setControles({ ...controles, [k]: v })}>
                    {k === "niveau" ? (c.annee ? t("controles.niveau", { n: c.annee }) : t("controles.niveauLibre")) : t(`controles.${k}`)}
                  </Case>
                ))}
                <ZoneTexte etiquette={t("commentaire")} hauteur={90} name="commentaire" maxLength={COMMENTAIRE_MAX} autoComplete="off" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} erreur={sansCommentaire ? t("commentaireFaux") : undefined} />
                <Bouton type="submit" name="decision" value="publie" variante="y" grand bloc disabled={enCours} enCours={enCours && voulue === "publie"}>
                  {t(c.publie ? "garder" : "publier")}
                </Bouton>
                <Bouton type="submit" name="decision" value="correction" variante="s" bloc disabled={enCours} enCours={enCours && voulue === "correction"}>
                  {t("corriger")}
                </Bouton>
                <Bouton type="submit" name="decision" value="refuse" variante="r" bloc disabled={enCours} enCours={enCours && voulue === "refuse"}>
                  {t(c.publie ? "retirer" : "refuser")}
                </Bouton>
              </Formulaire>
            )}
            {ferme ? (
              <BoutonLien variante="s" bloc href={route("AdminContenus")}>
                {t("suivant")}
              </BoutonLien>
            ) : null}
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
