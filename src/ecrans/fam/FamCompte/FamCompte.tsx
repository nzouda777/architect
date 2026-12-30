"use client";

import { useTranslations } from "next-intl";
import { startTransition, useState, useTransition, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { Reponse } from "@/server/acces/cadre";
import { quitter } from "@/server/actions/cpt";
import { inviterParent, modifierAvis, modifierCompte } from "@/server/actions/fam";
import { Aller, Bouton, Carte, Champ, Colonnes, CoqueEspace, EntetePage, Interrupteur, Lien, Liste, Note, Rang, Texte, Titre } from "@/ui";
import type { CadreFamille } from "../types";

const AVIS = ["bilan", "message", "nouvelles"] as const;
type Avis = Record<(typeof AVIS)[number], boolean>;
const LANGUES = ["fr-CA", "en-CA"] as const;
export interface DonneesCompte extends CadreFamille {
  courriel: string;
  langue: (typeof LANGUES)[number];
  avis: Avis;
  enfants: { id: string; prenom: string }[];
  /** Le courriel est l'identité de connexion : il ne change pas ici. */
  courrielFixe?: boolean;
}

export function FamCompte({ utilisateur, enfant, courriel, langue: l, avis, enfants, courrielFixe }: DonneesCompte) {
  const t = useTranslations("fam.FamCompte");
  const message = useMessage();
  const [nom, setNom] = useState(utilisateur.nom);
  const [langue, setLangue] = useState(l);
  const compte = useEnvoi(modifierCompte);
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    startTransition(() => compte.envoyer(d));
  };
  const nomFaux = compte.reponse?.etat === "invalide";
  return (
    <CoqueEspace espace="famille" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("vous")}</Titre>
            <form onSubmit={soumettre} className={commun.form} noValidate>
              <Champ etiquette={t("nom")} name="nom" autoComplete="name" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} erreur={nomFaux ? t("nomFaux") : undefined} />
              <Champ etiquette={t("courriel")} type="email" autoComplete="email" readOnly value={courriel} />
              {courrielFixe ? (
                <Texte taille={15} gris>
                  {t.rich("courrielFixe", { lien: (x) => <Aller href={route("Contact")}>{x}</Aller> })}
                </Texte>
              ) : null}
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
              {compte.donnees ? (
                <Note ton="reussite" icone="coche" annonce>
                  {t(compte.donnees.langue === "en-CA" ? "anglais" : "enregistre")}
                </Note>
              ) : null}
              <Souci>{nomFaux ? null : message(compte.reponse)}</Souci>
            </form>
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
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    startTransition(() => envoyer(d));
  };
  const faux = reponse?.etat === "invalide" || donnees?.etat === "courriel" ? t("courrielFaux") : donnees?.etat === "soi" ? t("soi") : undefined;
  return (
    <Carte>
      <Titre niveau={2}>{t("autre")}</Titre>
      <Texte taille={16}>{t("autreTexte")}</Texte>
      {ouvert && !enfants.length ? <Note icone="groupe">{t("ajouterDabord")}</Note> : null}
      {ouvert && enfants.length && donnees?.etat !== "invite" ? (
        <form onSubmit={soumettre} className={commun.form} noValidate>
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
        </form>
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
