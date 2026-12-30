"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { startTransition, useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import type { ActionServeur, Reponse } from "@/server/acces/cadre";
import { Bouton, BoutonLien, Formulaire, Note, Rang, ZoneTexte, type VarianteBouton } from "@/ui";
import css from "./Geste.module.css";

type Props<D> = {
  action: ActionServeur<D>;
  /** Identifiants envoyés avec la demande. */
  champs?: Record<string, string>;
  /** Page où revenir après une confirmation par code. */
  chemin: string;
  /** Bouton qui ouvre le formulaire. */
  nom: ReactNode;
  /** Bouton qui envoie. Par défaut, le même texte. */
  envoyer?: ReactNode;
  variante?: VarianteBouton;
  /** Demande le motif, écrit au journal. */
  motif?: boolean;
  /** Une explication ou des champs de plus. */
  children?: ReactNode;
  /** Rend la phrase de réussite, ou `null` si le geste n'a pas eu lieu. */
  reussi: (d: D) => string | null;
  /** Appelé une fois, après la réponse. Rend `true` si la page ne doit pas être relue. */
  apres?: (d: D) => boolean;
  /** Rend la phrase d'un refus propre à ce geste. */
  refuse?: (d: D) => string | null;
  /** Un champ de l'écran est faux. */
  erreurs?: (champs: Record<string, string>) => string | null;
};

/** Un geste de l'équipe : un bouton, puis un court formulaire sur place. La réponse s'affiche au même endroit et la page se relit. */
export function Geste<D>({ action, champs = {}, chemin, nom, envoyer, variante = "s", motif, children, reussi, apres, refuse, erreurs }: Props<D>) {
  const t = useTranslations("admin.Geste");
  const message = useMessage();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [reponse, setReponse] = useState<Reponse<D> | null>(null);
  const [enCours, demarrer] = useTransition();
  const forme = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLDivElement>(null);
  const rendre = useRef(false);
  useEffect(() => {
    if (ouvert) forme.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea, button")?.focus();
    else if (rendre.current) bouton.current?.querySelector("button")?.focus();
    rendre.current = ouvert;
  }, [ouvert]);

  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    demarrer(async () => {
      const r = await action(donnees);
      startTransition(() => {
        setReponse(r);
        if (r.etat === "ok" && reussi(r.donnees) !== null) {
          setOuvert(false);
          if (!apres?.(r.donnees)) router.refresh();
        }
      });
    });
  };
  const donnees = reponse?.etat === "ok" ? reponse.donnees : null;
  const bon = donnees ? reussi(donnees) : null;
  const faux = reponse?.etat === "invalide" ? reponse.champs : {};
  const souci = donnees ? (bon === null ? (refuse?.(donnees) ?? null) : null) : reponse?.etat === "invalide" ? (faux.motif ? null : (erreurs?.(faux) ?? message(reponse))) : reponse?.etat === "confirmation" ? null : message(reponse);

  if (!ouvert) {
    return (
      <div ref={bouton} className={css.form}>
        <Bouton variante={variante} bloc onClick={() => (setReponse(null), setOuvert(true))}>
          {nom}
        </Bouton>
        {bon ? (
          <Note ton="reussite" annonce>
            {bon}
          </Note>
        ) : null}
      </div>
    );
  }
  return (
    <div ref={forme}>
    <Formulaire onSubmit={soumettre} noValidate className={css.form}>
      {Object.entries(champs).map(([cle, valeur]) => (
        <input key={cle} type="hidden" name={cle} value={valeur} />
      ))}
      {children}
      {motif ? <ZoneTexte etiquette={t("motif")} name="motif" hauteur={80} maxLength={300} autoComplete="off" required erreur={faux.motif ? t("motifFaux") : undefined} /> : null}
      {reponse?.etat === "confirmation" ? (
        <>
          <Note ton="attente" annonce>
            {t("confirmation")}
          </Note>
          <BoutonLien variante="y" bloc href={`${route("CptDouble")}?confirmer=1&suite=${encodeURIComponent(chemin)}`}>
            {t("confirmer")}
          </BoutonLien>
        </>
      ) : null}
      <Souci>{souci}</Souci>
      <Rang>
        <Bouton type="submit" variante={variante === "s" ? "p" : variante} enCours={enCours}>
          {envoyer ?? nom}
        </Bouton>
        <Bouton variante="s" disabled={enCours} onClick={() => setOuvert(false)}>
          {t("annuler")}
        </Bouton>
      </Rang>
    </Formulaire>
    </div>
  );
}
