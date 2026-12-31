"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import type { Reponse } from "@/server/acces/cadre";
import { regler } from "@/server/actions/eleve";
import { BoutonLien, Carte, ChoixSegmente, CoqueEleve, Interrupteur, Texte, Titre, type Eleve } from "@/ui";
import commun from "../commun.module.css";
import { Entete } from "../Entete";
import { usePret, useReglages } from "../Espace";
import { TAILLES, type Bascule, type Reglages } from "../reglages";
import { Quitter } from "../Quitter";
import css from "./ElvReglages.module.css";

/** Chaque choix s'applique tout de suite à l'écran, puis s'enregistre pour tous les appareils de l'élève. */
export function ElvReglages({ eleve, horsLigne }: { eleve: Eleve; /** Absent sur la maquette. */ horsLigne?: string }) {
  const t = useTranslations("eleve.ElvReglages");
  const message = useMessage();
  const pret = usePret();
  const { reglages, appliquer } = useReglages();
  const [retour, setRetour] = useState<Reponse<unknown> | null>(null);
  const [enCours, lancer] = useTransition();

  /** Ce que la base a vraiment. Les envois partent dans l'ordre ; seul le dernier choix règle l'écran. */
  const sur = useRef(reglages);
  const dernier = useRef(0);

  function choisir(r: Reglages) {
    const moi = ++dernier.current;
    appliquer(r);
    setRetour(null);
    lancer(async () => {
      // Une panne du réseau et un refus se traitent pareil : l'écran revient à ce qui est enregistré.
      const x = await regler(r).catch(() => ({ etat: "refuse" }) as const);
      if (x.etat === "ok") sur.current = r;
      if (moi !== dernier.current) return;
      appliquer(sur.current, x.etat === "ok" ? x.donnees.version : undefined);
      setRetour(x);
    });
  }
  // Quitter la page pendant l'envoi perdrait le dernier choix sans rien dire.
  useEffect(() => {
    if (!enCours) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", retenir);
    return () => removeEventListener("beforeunload", retenir);
  }, [enCours]);

  const bascule = (cle: Bascule, detail?: string) => <Interrupteur titre={t(`choix.${cle}`)} detail={detail} actif={reglages[cle]} disabled={!pret} onChange={(v) => choisir({ ...reglages, [cle]: v })} />;
  return (
    <CoqueEleve actif="ElvProfil" eleve={eleve}>
      <Entete titre={t("titre")} />
      <div className={commun.colonnes}>
        <Carte ecart={0} className={css.moitie}>
          <Titre niveau={2}>{t("voir")}</Titre>
          {bascule("voix")}
          {bascule("lettres", t("lettresDetail"))}
          {bascule("contraste")}
          {bascule("calme", t("calmeDetail"))}
        </Carte>
        <Carte className={css.moitie}>
          <Titre niveau={2}>{t("jouer")}</Titre>
          <Titre niveau={3}>{t("taille")}</Titre>
          <ChoixSegmente etiquette={t("tailleCourte")} options={TAILLES.map((x) => ({ valeur: x, texte: t(`tailles.${x}`), disabled: !pret }))} valeur={reglages.taille} onChange={(taille) => choisir({ ...reglages, taille })} />
          {bascule("temps")}
          {bascule("sons")}
          {horsLigne ? (
            <BoutonLien variante="s" href={horsLigne}>
              {t("horsLigne")}
            </BoutonLien>
          ) : null}
          <Quitter>{t("deconnecter")}</Quitter>
          {retour?.etat === "ok" ? (
            <Texte taille={16} role="status">
              {t("enregistre")}
            </Texte>
          ) : null}
          <Souci>{retour && retour.etat !== "ok" ? (retour.etat === "refuse" ? t("echec") : message(retour)) : null}</Souci>
        </Carte>
      </div>
    </CoqueEleve>
  );
}
