"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { quitter } from "@/server/actions/cpt";
import { inviterParent, modifierAvis, modifierCompte } from "@/server/actions/fam";
import { Bouton, Carte, Champ, Colonnes, CoqueEspace, EntetePage, Formulaire, Interrupteur, Lien, Liste, Note, Rang, Texte, Titre } from "@/ui";
import type { CadreFamille } from "../types";

const AVIS = ["bilan", "message", "nouvelles"] as const;
type Avis = Record<(typeof AVIS)[number], boolean>;
const LANGUES = ["fr-CA", "en-CA"] as const;
export interface DonneesCompte extends CadreFamille {
  courriel: string;
  langue: (typeof LANGUES)[number];
  avis: Avis;
  enfants: { id: string; prenom: string }[];
}

export function FamCompte({ utilisateur, enfant, courriel: actuel, langue: l, avis, enfants }: DonneesCompte) {
  const t = useTranslations("fam.FamCompte");
  const message = useMessage();
  const [nom, setNom] = useState(utilisateur.nom);
  const [courriel, setCourriel] = useState(actuel);
  const [langue, setLangue] = useState(l);
  const compte = useEnvoi(modifierCompte);
  const champs = compte.reponse?.etat === "invalide" ? compte.reponse.champs : {};
  const d = compte.donnees;
  const courrielFaux = d?.etat === "refus" ? t(d.raison === "invalide" ? "courrielFaux" : d.raison) : champs.courriel ? t("courrielFaux") : undefined;
  return (
    <CoqueEspace espace="famille" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("vous")}</Titre>
            <Formulaire onSubmit={soumettre(compte.envoyer)} className={commun.form} noValidate>
              <Champ etiquette={t("nom")} name="nom" autoComplete="name" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} erreur={champs.nom ? t("nomFaux") : undefined} />
              <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="email" maxLength={254} value={courriel} onChange={(e) => setCourriel(e.target.value)} erreur={courrielFaux} />
              <Liste etiquette={t("langue")} name="langue" value={langue} onChange={(e) => setLangue(e.target.value as typeof langue)}>
                {LANGUES.map((x) => (
                  <option key={x} value={x} lang={x}>
                    {t(x)}
                  </option>
                ))}
              </Liste>
              <Bouton type="submit" enCours={compte.enCours}>
                {t("enregistrer")}
              </Bouton>
              {d?.etat === "enregistre" ? (
                <Note ton="reussite" icone="coche" annonce>
                  {t(d.langue === "en-CA" ? "anglais" : "enregistre")}
                </Note>
              ) : d?.etat === "confirmer" ? (
                <Note icone="enveloppe" annonce>
                  {t("confirmer", { adresse: d.adresse })}
                </Note>
              ) : null}
              <Souci>{champs.nom || champs.courriel ? null : message(compte.reponse)}</Souci>
            </Formulaire>
          </Carte>
        }
        etroite={
          <>
            <AvisParCourriel depart={avis} />
            <AutreParent enfants={enfants} />
            <Carte>
              <FormAction action={quitter} variante="s" bloc>
                {t("deconnecter")}
              </FormAction>
              <Lien href={route("EtatSuppr")}>{t("supprimer")}</Lien>
            </Carte>
          </>
        }
      />
    </CoqueEspace>
  );
}

function AvisParCourriel({ depart }: { depart: Avis }) {
  const t = useTranslations("fam.FamCompte");
  const message = useMessage();
  const [avis, setAvis] = useState(depart);
  const [reponse, setReponse] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();
  const changer = (cle: keyof Avis) => (actif: boolean) => {
    const avant = avis;
    setAvis({ ...avis, [cle]: actif });
    lancer(async () => {
      const r = await modifierAvis({ avis: cle, actif });
      if (r.etat !== "ok") setAvis(avant);
      setReponse(r);
    });
  };
  return (
    <Carte ecart={2}>
      <Titre niveau={2}>{t("recevoir")}</Titre>
      {AVIS.map((a) => (
        <Interrupteur key={a} titre={t(a)} detail={a === "bilan" ? t("bilanDetail") : undefined} actif={avis[a]} onChange={changer(a)} disabled={enCours} />
      ))}
      <Souci>{message(reponse)}</Souci>
    </Carte>
  );
}

function AutreParent({ enfants }: { enfants: DonneesCompte["enfants"] }) {
  const t = useTranslations("fam.FamCompte");
  const message = useMessage();
  const [ouvert, setOuvert] = useState(false);
  const [courriel, setCourriel] = useState("");
  const [eleve, setEleve] = useState(enfants[0]?.id ?? "");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(inviterParent);
  const faux = reponse?.etat === "invalide" || donnees?.etat === "courriel" ? t("courrielFaux") : donnees?.etat === "soi" ? t("soi") : undefined;
  return (
    <Carte>
      <Titre niveau={2}>{t("autre")}</Titre>
      <Texte taille={16}>{t("autreTexte")}</Texte>
      {ouvert && !enfants.length ? <Note icone="groupe">{t("ajouterDabord")}</Note> : null}
      {ouvert && enfants.length && donnees?.etat !== "invite" ? (
        <Formulaire onSubmit={soumettre(envoyer)} className={commun.form} noValidate>
          <Champ autoFocus etiquette={t("sonCourriel")} type="email" name="courriel" autoComplete="off" value={courriel} onChange={(e) => setCourriel(e.target.value)} erreur={faux} />
          {enfants.length > 1 ? (
            <Liste etiquette={t("enfant")} name="eleve" value={eleve} onChange={(e) => setEleve(e.target.value)}>
              {enfants.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.prenom}
                </option>
              ))}
            </Liste>
          ) : (
            <input type="hidden" name="eleve" value={eleve} />
          )}
          <Rang>
            <Bouton type="submit" enCours={enCours}>
              {t("envoyer")}
            </Bouton>
            <Bouton variante="s" onClick={() => setOuvert(false)}>
              {t("annuler")}
            </Bouton>
          </Rang>
          <Souci>{faux ? null : message(reponse)}</Souci>
        </Formulaire>
      ) : null}
      {donnees?.etat === "invite" ? (
        <Note ton="reussite" icone="coche" annonce>
          {t("invite")}
        </Note>
      ) : null}
      {ouvert ? null : (
        <Bouton variante="s" bloc onClick={() => setOuvert(true)}>
          {t("inviter")}
        </Bouton>
      )}
    </Carte>
  );
}
