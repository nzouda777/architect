"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { lireMontant } from "@/ecrans/pay/montant";
import { ecrireCents } from "@/ecrans/site/licence";
import { route } from "@/routes";
import { rembourser } from "@/server/actions/pay-equipe";
import type { Reponse } from "@/server/acces/cadre";
import { Bouton, BoutonLien, Carte, Champ, ChoixCartes, Formulaire, Liste, Note, Rang, Texte, Titre, ZoneTexte } from "@/ui";
import css from "./AdmPaiement.module.css";

export const RAISONS = ["change_avis", "double_paiement", "panne"] as const;
export type RaisonRendre = (typeof RAISONS)[number];
export interface PropsRembourser {
  id: string;
  client: string;
  /** Ce qui reste à rendre, en cents. Le serveur le recalcule. */
  reste: number;
  /** Ce que la personne a demandé. */
  demande?: { raison: string; detail: string | null; choix: RaisonRendre } | null;
  /** Sur `/ref` : la maquette, sans motif ni confirmation, et sans geste. */
  exemple?: boolean;
}

/** Rendre de l'argent, en deux temps : remplir, puis confirmer. Le serveur refait tous les contrôles et plafonne le montant. */
export function Rembourser({ id, client, reste, demande, exemple }: PropsRembourser) {
  const t = useTranslations("admin.AdmPaiement");
  const message = useMessage();
  const router = useRouter();
  const [part, setPart] = useState<"tout" | "partie">("tout");
  const [montant, setMontant] = useState("");
  const [raison, setRaison] = useState<RaisonRendre>(demande?.choix ?? "change_avis");
  const [motif, setMotif] = useState("");
  const [confirme, setConfirme] = useState(false);
  const [faux, setFaux] = useState<{ montant?: boolean; motif?: boolean }>({});
  const [reponse, setReponse] = useState<Reponse<{ etat: string; reste?: number }> | null>(null);
  const [enCours, demarrer] = useTransition();
  const oui = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirme) oui.current?.querySelector("button")?.focus();
  }, [confirme]);

  const cents = part === "tout" ? reste : lireMontant(montant);
  /** Changer un champ annule la confirmation : on confirme toujours ce qu'on voit. */
  const changer = <T,>(poser: (v: T) => void) => (v: T) => (poser(v), setConfirme(false), setReponse(null));
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = { montant: cents <= 0, motif: motif.trim().length < 3 };
    setFaux(f);
    if (f.montant || f.motif) return setConfirme(false);
    if (!confirme) return setConfirme(true);
    demarrer(async () => {
      const r = await rembourser({ paiement: id, part, montant, raison, motif, vu: reste });
      setReponse(r as Reponse<{ etat: string; reste?: number }>);
      setConfirme(false);
      if (r.etat === "ok") router.refresh();
    });
  };
  const d = reponse?.etat === "ok" ? reponse.donnees : null;
  const souci = !reponse || reponse.etat === "confirmation" ? null : d ? (d.etat === "trop" ? (d.reste ? t("trop", { reste: ecrireCents(d.reste) }) : t("rienReste")) : d.etat === "hors_stripe" ? t("hors") : null) : message(reponse);

  const champs = (
    <>
      <ChoixCartes
        etiquette={t("montant")}
        min={130}
        valeur={part}
        onChange={changer(setPart)}
        options={[
          { valeur: "tout", texte: t("tout"), detail: ecrireCents(reste) },
          { valeur: "partie", texte: t("partie"), detail: t("saisir") },
        ]}
      />
      {part === "partie" ? <Champ etiquette={t("montant")} name="montant" inputMode="decimal" autoComplete="off" value={montant} erreur={faux.montant ? t("montantFaux") : undefined} onChange={(e) => changer(setMontant)(e.target.value)} /> : null}
      <Liste etiquette={t("raison")} name="raison" value={raison} onChange={(e) => changer(setRaison)(e.target.value as RaisonRendre)}>
        {RAISONS.map((r) => (
          <option key={r} value={r}>
            {t(`raisons.${r}`)}
          </option>
        ))}
      </Liste>
    </>
  );
  if (exemple) {
    return (
      <Carte>
        <Titre niveau={2}>{t("rembourser")}</Titre>
        {champs}
        <BoutonLien variante="r" grand bloc href={route("AdmRembourse", { id })}>
          {t("rembourser")}
        </BoutonLien>
        <Texte taille={15} gris>
          {t("prevenu")}
        </Texte>
      </Carte>
    );
  }
  return (
    <Carte>
      <Titre niveau={2}>{t("rembourser")}</Titre>
      {demande ? (
        <Note ton="attente">
          {t("demande", { raison: demande.raison })}
          {demande.detail ? <> « {demande.detail} »</> : null}
        </Note>
      ) : null}
      <Formulaire onSubmit={soumettre} noValidate className={css.form}>
        {champs}
        <ZoneTexte etiquette={t("motif")} name="motif" hauteur={80} maxLength={300} autoComplete="off" required value={motif} erreur={faux.motif ? t("motifFaux") : undefined} onChange={(e) => changer(setMotif)(e.target.value)} />
        {reponse?.etat === "confirmation" ? (
          <>
            <Note ton="attente" annonce>
              {t("code")}
            </Note>
            <BoutonLien variante="y" bloc href={`${route("CptDouble")}?confirmer=1&suite=${encodeURIComponent(route("AdmPaiement", { id }))}`}>
              {t("entrerCode")}
            </BoutonLien>
          </>
        ) : null}
        <Souci>{souci}</Souci>
        {confirme ? (
          <div ref={oui} className={css.confirmer}>
            <Titre niveau={3}>{t("confirmerTitre", { montant: ecrireCents(cents), nom: client })}</Titre>
            <Rang>
              <Bouton type="submit" variante="r" enCours={enCours}>
                {t("confirmer")}
              </Bouton>
              <Bouton variante="s" disabled={enCours} onClick={() => setConfirme(false)}>
                {t("annuler")}
              </Bouton>
            </Rang>
          </div>
        ) : (
          <Bouton type="submit" variante="r" grand bloc>
            {t("rembourser")}
          </Bouton>
        )}
      </Formulaire>
      <Texte taille={15} gris>
        {t(raison === "double_paiement" ? "prevenirDouble" : "prevenir")}
      </Texte>
    </Carte>
  );
}
