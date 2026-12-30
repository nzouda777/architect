"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { ecrireNombre } from "@/ecrans/site/licence";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { annulerImport, confirmerImport, corrigerLigne } from "@/server/actions/ecole";
import { Bouton, BoutonLien, Carte, Champ, CoqueEspace, EntetePage, Etapes, Etiquette, Grille, Lien, Liste, Note, Rang, Statistique, Tableau, Texte } from "@/ui";
import type { CadreEcole } from "../types";

type Probleme = "prenom_manquant" | "classe_inconnue" | "enseignant_inconnu" | "doublon" | "eleve_connu";
export interface LigneMontree {
  numero: number;
  /** `null` : la correction suffit. */
  probleme: Probleme | null;
  /** Ce que dit la ligne : « 4A », « Emma P. ». */
  montre: string;
  /** Valeur de départ du champ de correction. Vide dans l'application : la personne choisit. */
  depart: string;
  /** `eleve_connu` : le même élève dans une autre classe, ou un autre élève. */
  choix?: { valeur: string; nom: string }[];
}
export interface DonneesImport extends CadreEcole {
  id: string;
  fichier: string;
  ouvert: boolean;
  pretes: number;
  aCorriger: number;
  lignes: LigneMontree[];
  /** Lignes à corriger qui ne tiennent pas dans le tableau. */
  autres: number;
  classes: string[];
  enseignants: string[];
}
const CHAMP = { prenom_manquant: "prenom", classe_inconnue: "classe", enseignant_inconnu: "enseignant", doublon: "initiale", eleve_connu: "connu" } as const;

export function EcoImport({ utilisateur, id, fichier, ouvert, pretes, aCorriger, lignes, autres, classes, enseignants }: DonneesImport) {
  const t = useTranslations("ecole.EcoImport");
  const message = useMessage();
  const confirmer = useEnvoi(confirmerImport);
  const annuler = useEnvoi(annulerImport);
  const fait = confirmer.donnees?.etat === "importe" ? confirmer.donnees : null;
  const fini = Boolean(fait) || !ouvert || confirmer.donnees?.etat === "fini";
  return (
    <CoqueEspace espace="ecole" actif="EcoClasses" utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route("EcoClasses")}>{t("retour")}</Lien>} titre={t(fini ? "fini" : "titre")} sousTitre={fichier} />
      <Etapes etiquette={t("etapes")} etapes={[t("fichier"), t("verification"), t("import")]} actuelle={fini ? 2 : 1} />
      {fini ? (
        <>
          {fait ? (
            <Grille min={190}>
              <Statistique nom={t("ajoutes")} valeur={ecrireNombre(fait.ajoutes)} />
              {fait.deplaces ? <Statistique nom={t("deplaces")} valeur={ecrireNombre(fait.deplaces)} /> : null}
              <Statistique nom={t("deja")} valeur={ecrireNombre(fait.deja)} />
              {fait.ignores ? <Statistique nom={t("ignores")} valeur={ecrireNombre(fait.ignores)} attention /> : null}
            </Grille>
          ) : null}
          <Carte>
            {fait ? (
              <Note ton="reussite" icone="coche" annonce>
                {t("merci", { classes: fait.classes })}
              </Note>
            ) : (
              <Texte taille={16}>{t("ferme")}</Texte>
            )}
            <BoutonLien href={route("EcoClasses")}>{t("voirClasses")}</BoutonLien>
          </Carte>
        </>
      ) : (
        <>
          <Grille min={190}>
            <Statistique nom={t("pretes")} valeur={ecrireNombre(pretes)} />
            {aCorriger ? <Statistique nom={t("aCorriger")} valeur={ecrireNombre(aCorriger)} attention /> : <Statistique nom={t("aCorriger")} valeur="0" />}
          </Grille>
          <Carte>
            {lignes.length ? (
              <Tableau legende={t("problemes")} entetes={[t("ligne"), t("probleme"), t("correction")]}>
                {lignes.map((l) => (
                  <Rangee key={l.numero} id={id} ligne={l} classes={classes} enseignants={enseignants} />
                ))}
              </Tableau>
            ) : (
              <Texte taille={16}>{t("toutBon")}</Texte>
            )}
            {autres ? <Texte taille={15}>{t("autres", { nombre: autres })}</Texte> : null}
            <Rang>
              <form action={confirmer.envoyer}>
                <input type="hidden" name="import" value={id} />
                <Bouton type="submit" variante="y" grand enCours={confirmer.enCours} disabled={!pretes}>
                  {t("importer", { nombre: pretes })}
                </Bouton>
              </form>
              <form action={annuler.envoyer}>
                <input type="hidden" name="import" value={id} />
                <Bouton type="submit" variante="s" grand enCours={annuler.enCours}>
                  {t("annuler")}
                </Bouton>
              </form>
            </Rang>
            <Souci>{message(confirmer.reponse) ?? message(annuler.reponse)}</Souci>
          </Carte>
        </>
      )}
    </CoqueEspace>
  );
}

function Rangee({ id, ligne: l, classes, enseignants }: { id: string; ligne: LigneMontree; classes: string[]; enseignants: string[] }) {
  const t = useTranslations("ecole.EcoImport");
  const message = useMessage();
  const router = useRouter();
  const [valeur, setValeur] = useState(l.depart);
  const [reponse, setReponse] = useState<Reponse<{ etat: string }> | null>(null);
  const [enCours, lancer] = useTransition();
  if (!l.probleme)
    return (
      <tr>
        <th scope="row">{l.numero}</th>
        <td>{l.montre}</td>
        <td>
          <Etiquette ton="reussite">{t("corrigee")}</Etiquette>
        </td>
      </tr>
    );
  const champ = CHAMP[l.probleme];
  const corriger = () =>
    lancer(async () => {
      const r = await corrigerLigne({ import: id, ligne: l.numero, [champ]: valeur === SANS ? "" : valeur });
      setReponse(r);
      if (r.etat === "ok") router.refresh();
    });
  const choix = l.choix ?? (champ === "classe" ? classes : champ === "enseignant" ? enseignants : null)?.map((c) => ({ valeur: c, nom: c }));
  const encore = reponse?.etat === "ok" && reponse.donnees.etat === "encore" ? t("encore") : undefined;
  return (
    <tr>
      <th scope="row">{l.numero}</th>
      <td>{t(`probleme_${l.probleme}`, { montre: l.montre })}</td>
      <td>
        {choix ? (
          <Liste etiquette={t(champ)} name={`${champ}-${l.numero}`} value={valeur} onChange={(e) => setValeur(e.target.value)} erreur={encore}>
            {l.depart ? null : <option value="">{t("choisir")}</option>}
            {champ === "enseignant" ? <option value={SANS}>{t("sansEnseignant")}</option> : null}
            {choix.map((c) => (
              <option key={c.valeur} value={c.valeur}>
                {c.nom}
              </option>
            ))}
          </Liste>
        ) : (
          <Champ etiquette={t(champ)} name={`${champ}-${l.numero}`} autoComplete="off" maxLength={60} value={valeur} onChange={(e) => setValeur(e.target.value)} onKeyDown={(e) => e.key === "Enter" && valeur && corriger()} erreur={encore} />
        )}
        {valeur && valeur !== l.depart ? (
          <Bouton variante="s" onClick={corriger} enCours={enCours}>
            {t("corriger")}
          </Bouton>
        ) : null}
        <Souci>{message(reponse)}</Souci>
      </td>
    </tr>
  );
}
const SANS = "-";
