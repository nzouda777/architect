"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { basculerModeleJeu, reglerModele, revenirVersion } from "@/server/actions/administration-b";
import { Bouton, BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Etiquette, Formulaire, Interrupteur, Lien, Ligne, Liste, Note, Rang, Texte, Titre } from "@/ui";
import { Geste } from "../Geste/Geste";
import type { PropsCadre } from "../types";
import css from "./AdmModele.module.css";
import { LETTRES, NOMBRES, type ReglagesMots } from "./reglages";

export interface DonneesModele {
  slug: string;
  /** « Forêt des mots », le nom que voit l'élève. */
  nom: string;
  /** « Trouver le mot », le nom que voit l'adulte. */
  nomAdulte: string;
  actif: boolean;
  /** Version en service. */
  version: number | null;
  brouillon: number | null;
  /** `null` : ce modèle n'a pas encore de réglage. */
  reglages: ReglagesMots | null;
  /** Où l'essayer. `null` : pas encore jouable. */
  essai: string | null;
  versions: { id: string; version: number; etat: "brouillon" | "en_service" | "retiree" }[];
}
type Regle = { etat: "sansReglage" } | { etat: "pareil" } | { etat: "enService" | "brouillon"; version: number };
type Revenue = { etat: "change" } | { etat: "revenue"; version: number };

export function AdmModele({ utilisateur, visibles, exemple, ...m }: PropsCadre & DonneesModele & { /** Maquette : ni désactivation, ni note sur le moteur. */ exemple?: boolean }) {
  const t = useTranslations("admin.AdmModele");
  const router = useRouter();
  const message = useMessage();
  const [r, setR] = useState(m.reglages);
  const [reponse, setReponse] = useState<Reponse<Regle> | null>(null);
  const [retour, setRetour] = useState<Reponse<Revenue> | null>(null);
  /** Bouton pressé : un mode, ou l'identifiant d'une version. */
  const [presse, setPresse] = useState("");
  const [enCours, demarrer] = useTransition();
  const changer = (x: Partial<ReglagesMots>) => {
    setReponse(null);
    setR((avant) => (avant ? { ...avant, ...x } : avant));
  };
  const envoyer = (mode: "brouillon" | "service") => {
    if (!r) return;
    setPresse(mode);
    setRetour(null);
    demarrer(async () => {
      const x = await reglerModele({ modele: m.slug, mode, ...r });
      setReponse(x);
      if (x.etat === "ok") router.refresh();
    });
  };
  const revenir = (version: string) => {
    setPresse(version);
    setReponse(null);
    demarrer(async () => {
      const x = await revenirVersion({ modele: m.slug, version });
      setRetour(x);
      if (x.etat === "ok") router.refresh();
    });
  };
  const d = reponse?.etat === "ok" ? reponse.donnees : null;
  const v = retour?.etat === "ok" ? retour.donnees : null;
  return (
    <CoqueEspace espace="administration" actif="AdminJeux" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage retour={<Lien href={route("AdminJeux")}>{t("retour")}</Lien>} titre={m.nom} sousTitre={m.version === null ? t("sansVersion") : t("version", { n: m.version })} />
      {m.actif ? null : <Note ton="alerte">{t("desactive")}</Note>}
      <Colonnes
        large={
          <Carte>
            {r ? (
              <Formulaire
                noValidate
                className={css.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  const bouton = (e.nativeEvent as SubmitEvent).submitter;
                  envoyer(bouton instanceof HTMLButtonElement && bouton.value === "service" ? "service" : "brouillon");
                }}
              >
                {m.brouillon === null ? null : <Note>{t("brouillonOuvert", { n: m.brouillon })}</Note>}
                <Liste etiquette={t("lettres")} name="lettres" value={r.lettres} onChange={(e) => changer({ lettres: LETTRES.find((x) => x === e.target.value) ?? r.lettres })}>
                  {LETTRES.map((x) => (
                    <option key={x} value={x}>
                      {t("nLettres", { n: x })}
                    </option>
                  ))}
                </Liste>
                <Liste etiquette={t("mots")} name="mots" value={r.mots} onChange={(e) => changer({ mots: NOMBRES.find((x) => String(x) === e.target.value) ?? r.mots })}>
                  {NOMBRES.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Liste>
                <Interrupteur titre={t("diagonales")} detail={t("diagonalesDetail")} actif={r.diagonales} onChange={(diagonales) => changer({ diagonales })} />
                <Interrupteur titre={t("indice")} actif={r.indice} onChange={(indice) => changer({ indice })} />
                <Interrupteur titre={t("voix")} actif={r.voix} onChange={(voix) => changer({ voix })} />
                <Rang>
                  <Bouton type="submit" name="mode" value="brouillon" variante="s" disabled={enCours} enCours={enCours && presse === "brouillon"}>
                    {t("enregistrer")}
                  </Bouton>
                  <Bouton type="submit" name="mode" value="service" variante="y" disabled={enCours} enCours={enCours && presse === "service"}>
                    {t("mettreEnService")}
                  </Bouton>
                </Rang>
                {d ? (
                  <Note ton={d.etat === "pareil" || d.etat === "sansReglage" ? "info" : "reussite"} annonce>
                    {d.etat === "pareil" || d.etat === "sansReglage" ? t(d.etat) : t(`faits.${d.etat}`, { n: d.version })}
                  </Note>
                ) : null}
                <Souci>{message(reponse)}</Souci>
                {exemple ? null : (
                  <Texte taille={15} gris>
                    {t("moteur")}
                  </Texte>
                )}
              </Formulaire>
            ) : (
              <Texte>{t("sansReglage")}</Texte>
            )}
          </Carte>
        }
        etroite={
          <>
            <Carte>
              <Titre niveau={2}>{t("apercu")}</Titre>
              <Texte taille={16}>{t(m.essai === null ? "sansEssai" : m.slug === "mots" ? "testezMots" : "testez")}</Texte>
              {m.essai ? (
                <BoutonLien variante="s" bloc href={m.essai}>
                  {t("jouer")}
                </BoutonLien>
              ) : null}
            </Carte>
            <Carte>
              <Titre niveau={2}>{t("versions")}</Titre>
              <div>
                {m.versions.map((x, i) => (
                  <Ligne
                    key={x.id}
                    premiere={i === 0}
                    droite={
                      x.etat === "retiree" ? (
                        <Bouton variante="s" disabled={enCours} enCours={enCours && presse === x.id} aria-label={exemple ? undefined : t("revenirA", { n: x.version })} onClick={() => (exemple ? undefined : revenir(x.id))}>
                          {t("revenir")}
                        </Bouton>
                      ) : (
                        <Etiquette ton={x.etat === "en_service" ? "reussite" : "attente"}>{t(`etats.${x.etat}`)}</Etiquette>
                      )
                    }
                  >
                    {t("nVersion", { n: x.version })}
                  </Ligne>
                ))}
              </div>
              {v?.etat === "revenue" ? (
                <Note ton="reussite" annonce>
                  {t("faits.enService", { n: v.version })}
                </Note>
              ) : null}
              <Souci>{v?.etat === "change" ? t("change") : message(retour)}</Souci>
            </Carte>
            {exemple ? null : (
              <Carte>
                <Titre niveau={2}>{t(m.actif ? "retirer" : "remettre")}</Titre>
                <Texte taille={16}>{t(m.actif ? "retirerTexte" : "remettreTexte", { nom: m.nomAdulte })}</Texte>
                <Geste
                  action={basculerModeleJeu}
                  champs={{ modele: m.slug, vers: m.actif ? "desactive" : "actif" }}
                  chemin={route("AdmModele", { id: m.slug })}
                  nom={t(m.actif ? "desactiver" : "reactiver")}
                  variante={m.actif ? "r" : "s"}
                  motif
                  reussi={(x) => (x.etat === "fait" ? t(x.vers === "actif" ? "faits.actif" : "faits.desactive") : null)}
                  refuse={() => t("deja")}
                />
              </Carte>
            )}
          </>
        }
      />
    </CoqueEspace>
  );
}
