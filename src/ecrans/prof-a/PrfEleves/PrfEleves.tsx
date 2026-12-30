"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { ajouterEleves, demanderAccord, imprimerDemandes, lireEleves, relancerParents } from "@/server/actions/prof-a";
import { Barre, Bouton, Carte, Champ, ChoixSegmente, Colonnes, EntetePage, Etiquette, Formulaire, Lien, Ligne, Liste, Note, Tableau, Texte, Titre, TitreDetail, ZoneTexte } from "@/ui";
import { CoqueProf, type Prof } from "../commun";
import partage from "../commun.module.css";
import { Code, Papier } from "../Impression";
import css from "./PrfEleves.module.css";

export type Attente = {
  id: string;
  nom: string;
  prenom: string;
  etat: "enAttente" | "aDemander" | "papier" | "expiree";
  detail: { cle: "envoyeeLe" | "relanceeLe" | "feuilleLe"; date: string } | { cle: "refusRecu" | "aucuneDemande" };
};
export type Accords = { recus: number; total: number; lignes: Attente[]; relancables: number };
export type LigneLue = { ligne: number; prenom: string; initiale: string; annee: number | null; etat: "pret" | "doublon" | "prenom_manquant" | "annee_manquante" | "trop" };

const METHODES = ["liste", "fichier", "classroom"] as const;
type Methode = (typeof METHODES)[number];

export function PrfEleves({ prof, classe, accords, liste = "" }: { prof: Prof; classe: { id: string; nom: string; mixte: boolean }; accords: Accords; liste?: string }) {
  const t = useTranslations("prof-a.PrfEleves");
  const c = useTranslations("prof-a.commun");
  const annees = useTranslations("prof-a.PrfNouvelle");
  const message = useMessage();
  const [methode, setMethode] = useState<Methode>("liste");
  const [texte, setTexte] = useState(liste);
  const [fichier, setFichier] = useState("");
  const [annee, setAnnee] = useState("");
  const [corrige, setCorrige] = useState(false);
  const lecture = useEnvoi(lireEleves);
  const ajout = useEnvoi(ajouterEleves);
  const lu = !lecture.enCours && !corrige && lecture.donnees?.etat === "lue" ? lecture.donnees.lignes : null;
  const refus = lecture.donnees?.etat === "refus" ? lecture.donnees.raison : null;
  const champs = lecture.reponse?.etat === "invalide" ? lecture.reponse.champs : {};
  const prets = lu?.filter((l) => l.etat === "pret") ?? [];
  return (
    <CoqueProf prof={prof} actif="Classe" className={partage.imprimable}>
        <EntetePage retour={<Lien href={route("Classe", { id: classe.id })}>{c("retourClasse", { classe: classe.nom })}</Lien>} titre={t("titre", { classe: classe.nom })} sousTitre={t("sousTitre")} />
        <Colonnes
          large={
            lu ? (
              <Carte>
                <Titre niveau={2}>{t("verification")}</Titre>
                <Texte taille={16}>{t("verificationTexte")}</Texte>
                <Tableau min={560} legende={t("verification")} entetes={[t("ligne"), t("prenom"), t("initiale"), t("annees"), t("etat")]}>
                  {lu.map((l) => (
                    <tr key={l.ligne}>
                      <th scope="row">{l.ligne}</th>
                      <td>{l.prenom}</td>
                      <td>{l.initiale}</td>
                      <td>{l.annee ? annees("annees", { n: String(l.annee) }) : ""}</td>
                      <td>
                        <Etiquette ton={l.etat === "pret" ? "reussite" : "alerte"}>{t(l.etat)}</Etiquette>
                      </td>
                    </tr>
                  ))}
                </Tableau>
                {lu.some((l) => l.etat === "doublon") ? <Texte taille={16}>{t("doublonAide")}</Texte> : null}
                <Formulaire noValidate onSubmit={soumettre(ajout.envoyer)} className={commun.form}>
                  <input type="hidden" name="classe" value={classe.id} />
                  <input type="hidden" name="eleves" value={JSON.stringify(prets.map((l) => ({ prenom: l.prenom, initiale: l.initiale, annee: l.annee })))} />
                  <Bouton type="submit" variante="y" grand enCours={ajout.enCours} disabled={prets.length === 0}>
                    {t("ajouterN", { n: prets.length })}
                  </Bouton>
                  <Bouton variante="s" onClick={() => setCorrige(true)}>
                    {t("corriger")}
                  </Bouton>
                  <Souci>{message(ajout.reponse)}</Souci>
                </Formulaire>
              </Carte>
            ) : (
              <Carte>
                <ChoixSegmente etiquette={t("methode")} options={METHODES.map((valeur) => ({ valeur, texte: t(valeur) }))} valeur={methode} onChange={setMethode} />
                <Formulaire noValidate
                  onSubmit={soumettre((d) => {
                    setCorrige(false);
                    lecture.envoyer(d);
                  })}
                  className={commun.form}
                >
                  <input type="hidden" name="classe" value={classe.id} />
                  <input type="hidden" name="methode" value={methode} />
                  {methode === "liste" ? (
                    <ZoneTexte etiquette={t("unParLigne")} hauteur={150} name="texte" maxLength={6000} spellCheck={false} autoComplete="off" value={texte} onChange={(e) => setTexte(e.target.value)} erreur={champs.texte ? t("erreurVide") : undefined} />
                  ) : methode === "fichier" ? (
                    <>
                      <Texte taille={18}>{t("deposez")}</Texte>
                      <label className={css.fichier}>
                        {t("choisirUnFichier")}
                        <input
                          type="file"
                          name="fichier"
                          required
                          className={css.cache}
                          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                          onChange={(e) => setFichier(e.target.files?.[0]?.name ?? "")}
                        />
                      </label>
                      {fichier ? <Texte taille={16}>{t("fichierChoisi", { nom: fichier })}</Texte> : null}
                      <Souci>{refus ? t("refusFichier", { raison: refus }) : null}</Souci>
                    </>
                  ) : (
                    <>
                      <Texte taille={18}>{t("classroomTexte")}</Texte>
                      <Note>{t("classroomArrete")}</Note>
                    </>
                  )}
                  {classe.mixte && methode !== "classroom" ? (
                    <Liste etiquette={t("annee")} name="annee" value={annee} onChange={(e) => setAnnee(e.target.value)} erreur={champs.annee ? t("erreurAnnee") : undefined}>
                      <option value="" />
                      {["1", "2", "3", "4", "5", "6"].map((n) => (
                        <option key={n} value={n}>
                          {annees("annees", { n })}
                        </option>
                      ))}
                    </Liste>
                  ) : null}
                  {methode === "classroom" ? null : (
                    <Bouton type="submit" variante="y" grand enCours={lecture.enCours}>
                      {t("ajouter")}
                    </Bouton>
                  )}
                  <Souci>{champs.texte || champs.annee ? null : message(lecture.reponse)}</Souci>
                </Formulaire>
              </Carte>
            )
          }
          etroite={<AccordsParents classe={classe} accords={accords} />}
        />
    </CoqueProf>
  );
}

function AccordsParents({ classe, accords: a }: { classe: { id: string; nom: string }; accords: Accords }) {
  const t = useTranslations("prof-a.PrfEleves");
  const message = useMessage();
  const relance = useEnvoi(relancerParents);
  const papier = useEnvoi(imprimerDemandes);
  const router = useRouter();
  // Les dates et les états de la liste viennent du serveur.
  useEffect(() => {
    if (relance.donnees || papier.donnees) router.refresh();
  }, [relance.donnees, papier.donnees, router]);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [demander, setDemander] = useState(false);
  const feuilles = papier.donnees?.feuilles ?? null;
  const restants = a.lignes.filter((l) => l.etat !== "papier" || l.detail.cle !== "refusRecu").length;
  return (
    <Carte>
      <Titre niveau={2}>{t("accord")}</Titre>
      <Texte taille={16}>{t("recus", { recus: a.recus, total: a.total })}</Texte>
      <Barre valeur={a.total ? Math.round((a.recus / a.total) * 100) : 0} couleur="vert" />
      {a.lignes.length ? (
        <div>
          {a.lignes.map((l, i) => (
            <div key={l.id}>
              <Ligne premiere={i === 0} droite={<Etiquette ton={l.etat === "enAttente" ? "attente" : "neutre"}>{t(l.etat)}</Etiquette>}>
                <TitreDetail titre={l.nom} detail={"date" in l.detail ? t(l.detail.cle, { date: l.detail.date }) : t(l.detail.cle)} />
              </Ligne>
              {l.etat === "aDemander" || l.etat === "expiree" ? (
                ouvert === l.id ? (
                  <DemandeCourriel classe={classe.id} eleve={l} />
                ) : (
                  <Bouton variante="g" aria-label={t("demanderPour", { prenom: l.prenom })} onClick={() => setOuvert(l.id)}>
                    {t("demander")}
                  </Bouton>
                )
              ) : null}
            </div>
          ))}
        </div>
      ) : a.total ? (
        <Texte taille={16}>{t("tousRecus")}</Texte>
      ) : null}
      {a.lignes.length ? (
        <>
          <Formulaire noValidate onSubmit={soumettre(relance.envoyer)} className={commun.form}>
            <input type="hidden" name="classe" value={classe.id} />
            <Bouton type="submit" enCours={relance.enCours} disabled={a.relancables === 0}>
              {t("relancer", { n: a.relancables })}
            </Bouton>
            {relance.donnees ? (
              <Note ton="reussite" annonce>
                {t("relances", { n: relance.donnees.envoyes })}
              </Note>
            ) : null}
            <Souci>{message(relance.reponse)}</Souci>
          </Formulaire>
          {demander ? (
            <Formulaire noValidate onSubmit={soumettre(papier.envoyer)} className={commun.form}>
              <input type="hidden" name="classe" value={classe.id} />
              <Note ton="attente">{t("imprimerAvis")}</Note>
              <Bouton type="submit" variante="s" enCours={papier.enCours}>
                {t("imprimerConfirmer", { n: restants })}
              </Bouton>
              <Souci>{message(papier.reponse)}</Souci>
            </Formulaire>
          ) : (
            <Bouton variante="s" disabled={restants === 0} onClick={() => setDemander(true)}>
              {t("imprimer")}
            </Bouton>
          )}
        </>
      ) : null}
      {feuilles?.length ? <Feuilles classe={classe.nom} feuilles={feuilles} /> : null}
    </Carte>
  );
}

function DemandeCourriel({ classe, eleve }: { classe: string; eleve: Attente }) {
  const t = useTranslations("prof-a.PrfEleves");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(demanderAccord);
  const erreur = donnees?.etat === "refus" ? t(donnees.raison === "temporaire" ? "erreurTemporaire" : "erreurCourriel") : reponse?.etat === "invalide" ? t("erreurCourriel") : undefined;
  if (donnees?.etat === "envoyee")
    return (
      <Note ton="reussite" annonce>
        {t("demandeEnvoyee", { prenom: eleve.prenom })}
      </Note>
    );
  return (
    <Formulaire noValidate onSubmit={soumettre(envoyer)} className={css.demande}>
      <input type="hidden" name="classe" value={classe} />
      <input type="hidden" name="eleve" value={eleve.id} />
      <Champ etiquette={t("courriel")} type="email" name="courriel" autoComplete="off" maxLength={254} required autoFocus erreur={erreur} />
      <Bouton type="submit" enCours={enCours}>
        {t("envoyer")}
      </Bouton>
      <Souci>{donnees?.etat === "deja" ? t("erreurDeja") : reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
    </Formulaire>
  );
}

/** Une feuille par élève, visible sur le papier seulement. L'impression s'ouvre dès que les codes existent. */
function Feuilles({ classe, feuilles }: { classe: string; feuilles: { id: string; prenom: string; adresse: string }[] }) {
  const t = useTranslations("prof-a.PrfEleves");
  return (
    <Papier de={feuilles}>
      {feuilles.map((f) => (
        <section key={f.id} className={css.feuille}>
          <Titre niveau={2}>{t("feuilleTitre", { prenom: f.prenom })}</Titre>
          <Texte taille={18}>{t("feuilleTexte", { classe })}</Texte>
          <Texte taille={18}>{t("feuilleGeste")}</Texte>
          <Code texte={f.adresse} taille={240} nom={t("feuilleCode", { prenom: f.prenom })} />
          <Texte taille={16}>{t("feuilleFin")}</Texte>
        </section>
      ))}
    </Papier>
  );
}
