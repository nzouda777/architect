"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { choisir, donnerCode } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Champ, Portrait, Texte, Titre, type Personnage } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { personnageDe } from "../personnages";
import { useEnvoi } from "../useEnvoi";
import css from "./CptEleve.module.css";

const LireCarte = dynamic(() => import("./LireCarte").then((m) => m.LireCarte), { ssr: false });
export interface EleveListe {
  id: string;
  nom: string;
  personnage?: Personnage;
}

export function CptEleve({ code: depart = "", eleves = [], camera: ouverte = false }: { code?: string; eleves?: EleveListe[]; camera?: boolean }) {
  const t = useTranslations("cpt.CptEleve");
  const [code, setCode] = useState(depart);
  const [camera, setCamera] = useState(ouverte);
  const entree = useEnvoi(donnerCode);
  const choix = useEnvoi(choisir);
  const recu = entree.donnees?.etat === "ouverte" ? { code: entree.donnees.code, eleves: entree.donnees.eleves.map((e): EleveListe => ({ id: e.id, nom: `${e.prenom} ${e.initiale}`.trim() })) } : { code: depart, eleves };
  const inconnu = entree.donnees?.etat === "inconnu";
  const liste = !inconnu && code && propre(code) === propre(recu.code) ? recu.eleves : [];
  if (camera) return <LireCarte fermer={() => setCamera(false)} />;
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("titre")}</Titre>
      <form action={entree.envoyer} className={commun.form} noValidate>
        <Champ
          etiquette={t("code")}
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={40}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          erreur={entree.enCours ? undefined : inconnu ? t("inconnu") : entree.reponse && entree.reponse.etat !== "ok" ? t("erreur") : undefined}
        />
        {liste.length ? null : (
          <Bouton type="submit" variante="y" grand bloc enCours={entree.enCours}>
            {t("continuer")}
          </Bouton>
        )}
      </form>
      {liste.length ? (
        <>
          <strong id="qui">{t("quiEsTu")}</strong>
          <form action={choix.envoyer} className={css.eleves} aria-labelledby="qui">
            {liste.map((e) => (
              <button key={e.id} type="submit" name="eleve" value={e.id} className={css.eleve} disabled={choix.enCours} aria-busy={choix.enCours || undefined}>
                <Portrait taille={64} personnage={e.personnage ?? personnageDe(e.id)} />
                {e.nom}
              </button>
            ))}
          </form>
          <Souci>{choix.reponse && choix.reponse.etat !== "ok" ? t("erreur") : null}</Souci>
        </>
      ) : null}
      <Bouton variante="s" bloc onClick={() => setCamera(true)}>
        {t("carte")}
      </Bouton>
      <Texte taille={16} gris>
        {t("pasDansListe")}
      </Texte>
    </CarteCentree>
  );
}
const propre = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");
