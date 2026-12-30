"use client";

import { useTranslations } from "next-intl";
import { startTransition, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import commun from "@/ecrans/cpt/commun.module.css";
import { route } from "@/routes";
import { changerDomaine, changerRegle, oterDomaine, testerAdresse } from "@/server/actions/admin";
import { Bouton, Carte, Champ, CoqueEspace, EntetePage, Etiquette, Interrupteur, Lien, Ligne, Note, Rang, Tableau, Texte, Titre, TitreDetail, type Utilisateur } from "@/ui";
import css from "./AdmDomaines.module.css";

const REGLES = { temporaires: "regleTemporaires", sansServeur: "regleServeur", etiquettes: "regleEtiquettes" } as const;
type Regle = keyof typeof REGLES;
type Resultat = "acceptee" | "temporaire" | "sans_serveur" | "invalide";
export interface PropsAdmDomaines {
  utilisateur: Utilisateur;
  refuses: { domaine: string; origine: "automatique" | "equipe"; par: string | null; essais: number }[];
  acceptes: { domaine: string; ecole: string | null; par: string | null }[];
  regles: Record<Regle, boolean>;
  /** État de la maquette, sur /ref seulement. */
  saisie?: string;
  essai?: { courriel: string; resultat: Resultat };
}

export function AdmDomaines({ utilisateur, refuses, acceptes, regles, saisie = "", essai }: PropsAdmDomaines) {
  const t = useTranslations("admin.AdmDomaines");
  const message = useMessage();
  const [domaine, setDomaine] = useState(saisie);
  const [courriel, setCourriel] = useState(essai?.courriel ?? "");
  const ajout = useEnvoi(changerDomaine);
  const test = useEnvoi(testerAdresse);
  const resultat = test.donnees?.resultat ?? (test.reponse ? undefined : essai?.resultat);
  const par = (prenom: string | null) => (prenom ? t("parPersonne", { prenom }) : t("parEquipe"));
  return (
    <CoqueEspace espace="administration" actif="AdminJournal" utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route("AdmSecurite")}>{t("retour")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <div className={css.colonnes}>
        <div className={css.large}>
          <Carte>
            <Titre niveau={2}>{t("refuses")}</Titre>
            <form action={ajout.envoyer} className={commun.form} noValidate>
              <input type="hidden" name="regle" value="refuse" />
              <Rang aligner="bas">
                <Champ etiquette={t("ajouter")} className={css.champ} name="domaine" autoComplete="off" autoCapitalize="none" spellCheck={false} value={domaine} onChange={(e) => setDomaine(e.target.value)} erreur={ajout.reponse?.etat === "invalide" ? t("domaineFaux") : undefined} />
                <Bouton type="submit" enCours={ajout.enCours}>
                  {t("refuser")}
                </Bouton>
              </Rang>
            </form>
            <Souci>{ajout.reponse?.etat === "invalide" ? null : message(ajout.reponse)}</Souci>
            <Tableau min={600} legende={t("refuses")} entetes={[t("domaine"), t("origine"), t("essais"), ""]}>
              {refuses.map((d) => (
                <tr key={d.domaine}>
                  <th scope="row">{d.domaine}</th>
                  <td>{d.origine === "automatique" ? t("automatique") : par(d.par)}</td>
                  <td>{d.essais}</td>
                  <td>
                    {d.origine === "automatique" ? (
                      <FormAction action={changerDomaine} champs={{ domaine: d.domaine, regle: "autorise" }} variante="s">
                        {t("autoriser")}
                      </FormAction>
                    ) : (
                      <FormAction action={oterDomaine} champs={{ domaine: d.domaine }} variante="s">
                        {t("retirer")}
                      </FormAction>
                    )}
                  </td>
                </tr>
              ))}
            </Tableau>
            <Texte taille={15} gris>
              {t("essaisNote")}
            </Texte>
          </Carte>
          <Carte>
            <Titre niveau={2}>{t("acceptes")}</Titre>
            <div>
              {acceptes.map((d, i) => (
                <Ligne
                  key={d.domaine}
                  premiere={i === 0}
                  droite={
                    <FormAction action={oterDomaine} champs={{ domaine: d.domaine }} variante="s">
                      {t("retirer")}
                    </FormAction>
                  }
                >
                  <TitreDetail titre={d.domaine} detail={d.ecole ? t("ecole", { ecole: d.ecole }) : par(d.par)} />
                </Ligne>
              ))}
              <Ligne premiere={acceptes.length === 0} droite={<Etiquette ton="reussite">{t("automatiqueCourt")}</Etiquette>}>
                <TitreDetail titre={t("ecolesClientes")} detail={t("ecolesDetail")} />
              </Ligne>
            </div>
          </Carte>
        </div>
        <div className={css.etroite}>
          <Carte ecart={2}>
            <Titre niveau={2}>{t("regles")}</Titre>
            {(Object.keys(REGLES) as Regle[]).map((r) => (
              <Reglage key={r} regle={r} depart={regles[r]} />
            ))}
          </Carte>
          <Carte>
            <Titre niveau={2}>{t("tester")}</Titre>
            <form action={test.envoyer} className={commun.form} noValidate>
              <Champ etiquette={t("courriel")} name="courriel" autoComplete="off" value={courriel} onChange={(e) => setCourriel(e.target.value)} />
              <Bouton type="submit" variante="s" bloc enCours={test.enCours}>
                {t("testerBouton")}
              </Bouton>
            </form>
            {resultat ? (
              <Note ton={resultat === "acceptee" ? "reussite" : "alerte"} icone={resultat === "acceptee" ? "coche" : "croix"} annonce>
                {t(`resultats.${resultat}`)}
              </Note>
            ) : null}
            <Souci>{message(test.reponse)}</Souci>
          </Carte>
        </div>
      </div>
    </CoqueEspace>
  );
}

/** S'enregistre au toucher. En cas d'échec, le réglage revient à sa place et la raison s'affiche. */
function Reglage({ regle, depart }: { regle: Regle; depart: boolean }) {
  const t = useTranslations("admin.AdmDomaines");
  const message = useMessage();
  const [actif, setActif] = useState(depart);
  const [souci, setSouci] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const changer = (voulu: boolean) => {
    setActif(voulu);
    setEnCours(true);
    startTransition(async () => {
      const r = await changerRegle({ regle, actif: voulu });
      if (r.etat !== "ok") setActif(!voulu);
      setSouci(message(r));
      setEnCours(false);
    });
  };
  return (
    <>
      <Interrupteur titre={t(REGLES[regle])} detail={regle === "etiquettes" ? t("regleEtiquettesDetail") : undefined} actif={actif} onChange={changer} disabled={enCours} />
      <Souci>{souci}</Souci>
    </>
  );
}
