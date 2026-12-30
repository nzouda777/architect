"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { partagerJeu } from "@/server/actions/prof-b";
import { Bouton, BoutonLien, Carte, Case, ChoixSegmente, EntetePage, Formulaire, Lien, Liste, Note, Rang, Texte, Titre, ZoneTexte } from "@/ui";
import commun from "../commun.module.css";

export type PartageVue = {
  jeux: { id: string; titre: string; but?: string; remarque?: string }[];
  /** « Mélanie G. », calculée par le serveur. */
  signature: string;
  depart: { jeu: string; but: string; droit: boolean; sansEleve: boolean };
};

export function PrfPartage({ prof, vue: v }: { prof: Prof; vue: PartageVue }) {
  const t = useTranslations("prof-b.PrfPartage");
  const c = useTranslations("prof-b.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(partagerJeu);
  const [jeu, setJeu] = useState(v.depart.jeu);
  const [but, setBut] = useState(v.depart.but);
  const [droit, setDroit] = useState(v.depart.droit);
  const [sansEleve, setSansEleve] = useState(v.depart.sansEleve);
  const [signature, setSignature] = useState<"nom" | "anonyme">("nom");
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const choisi = v.jeux.find((j) => j.id === jeu);
  return (
    <CoqueProf prof={prof} actif="PrfBiblio">
      <EntetePage retour={<Lien href={route("PrfBiblio")}>{c("retourBiblio")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <div className={commun.etroit}>
        {v.jeux.length ? (
          <Carte marge={28}>
            <Formulaire noValidate onSubmit={soumettre(envoyer)} className={form.form}>
              <Liste
                etiquette={t("jeu")}
                name="jeu"
                value={jeu}
                onChange={(e) => {
                  setJeu(e.target.value);
                  const but = v.jeux.find((j) => j.id === e.target.value)?.but;
                  if (but) setBut(but);
                }}
              >
                {v.jeux.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.titre}
                  </option>
                ))}
              </Liste>
              {choisi?.remarque ? <Note ton="attente">{t("remarque", { texte: choisi.remarque })}</Note> : null}
              <ZoneTexte etiquette={t("but")} name="but" maxLength={400} value={but} onChange={(e) => setBut(e.target.value)} erreur={champs.but ? t("butFaux") : undefined} />
              <Case nom="droit" actif={droit} onChange={setDroit}>
                {t("droit")}
              </Case>
              <Case nom="sansEleve" actif={sansEleve} onChange={setSansEleve}>
                {t("sansEleve")}
              </Case>
              <Titre niveau={3}>{t("signature")}</Titre>
              <ChoixSegmente
                etiquette={t("signature")}
                valeur={signature}
                onChange={setSignature}
                options={[
                  { valeur: "nom", texte: v.signature },
                  { valeur: "anonyme", texte: t("anonyme") },
                ]}
              />
              <input type="hidden" name="signature" value={signature} />
              <Bouton type="submit" variante="y" grand enCours={enCours}>
                {t("envoyer")}
              </Bouton>
              <Souci>{champs.droit || champs.sansEleve ? t("casesFausses") : donnees?.etat === "deja" ? t("deja") : champs.but ? null : message(reponse)}</Souci>
            </Formulaire>
          </Carte>
        ) : (
          <Carte marge={28}>
            <Titre niveau={2}>{t("aucun")}</Titre>
            <Texte taille={16}>{t("aucunTexte")}</Texte>
            <Rang>
              <BoutonLien variante="s" href={route("Studio")}>
                {t("creer")}
              </BoutonLien>
            </Rang>
          </Carte>
        )}
      </div>
    </CoqueProf>
  );
}
