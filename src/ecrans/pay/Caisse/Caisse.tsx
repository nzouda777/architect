"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { confirmerEssai } from "@/server/actions/pay";
import { Texte } from "@/ui";
import css from "./Caisse.module.css";
import { CaisseStripe } from "./CaisseStripe";
import { ChampsExemple, Discretion } from "./ChampsExemple";
import { EnCours, ParDessus, Verification } from "./Etapes";

/** D'où viennent les champs. `null` : l'image de la maquette, pour `/ref`. */
/** `bientot` : le site n'a pas encore de clés de paiement. Sans lui, `ferme` est un arrêt passager. */
export type Encaisse = { genre: "stripe"; cle: string } | { genre: "essai" } | { genre: "ferme"; bientot?: boolean } | null;

export type CaisseProps = {
  encaisse: Encaisse;
  exemple?: "rempli" | "vide" | "erreur";
  /** Session préparée par le serveur. Absente : les champs attendent. */
  secret: string | null;
  /** Ce qu'il faut faire pour voir les champs. */
  attente: ReactNode;
  /** Montant que la banque montrerait. `null` : on enregistre une carte, sans rien débiter. */
  total: string | null;
  onRefus: () => void;
  /** Où aller quand Stripe a fini. Cette page relit Stripe : elle ne croit pas le navigateur. */
  vers: (session: string) => string;
  children: (p: { payer: () => void; pret: boolean }) => ReactNode;
};
const RIEN = { payer: () => undefined, pret: false };

/** Les champs de carte, puis ce qui les suit (accord, bouton). Aucun champ de carte n'est à nous : aucun numéro ne passe par notre serveur. */
export function Caisse(p: CaisseProps) {
  if (!p.encaisse)
    return (
      <>
        <ChampsExemple etat={p.exemple ?? "vide"} />
        {p.children({ ...RIEN, pret: true })}
      </>
    );
  if (!p.secret || p.encaisse.genre === "ferme")
    return (
      <>
        <Texte taille={16} role="status">
          {p.attente}
        </Texte>
        {p.children(RIEN)}
      </>
    );
  return p.encaisse.genre === "stripe" ? <CaisseStripe key={p.secret} {...p} cle={p.encaisse.cle} secret={p.secret} /> : <CaisseEssai key={p.secret} {...p} secret={p.secret} />;
}

const CARTES = { accepte: "4242", verifie: "3155", refuse: "0002", echoue_ensuite: "0341" } as const;
type Carte = keyof typeof CARTES;
/** Le double local : on choisit la réponse de la banque, on ne tape jamais de numéro. N'existe pas en ligne. */
function CaisseEssai({ secret, total, onRefus, vers, children }: CaisseProps & { secret: string }) {
  const t = useTranslations("pay.Caisse");
  const message = useMessage();
  const [carte, setCarte] = useState<Carte>("accepte");
  const [souci, setSouci] = useState<string | null>(null);
  const [phase, setPhase] = useState<"form" | "attente" | "banque">("form");
  const [, demarrer] = useTransition();
  const envoyer = (approuve: "oui" | "non") => {
    if (phase === "attente") return;
    setSouci(null);
    setPhase("attente");
    demarrer(async () => {
      const r = await confirmerEssai({ secret, carte, approuve });
      const etat = r.etat === "ok" ? r.donnees.etat : null;
      if (etat === "fini") return window.location.assign(vers(secret.split("_secret_")[0]!));
      setPhase(etat === "verification" ? "banque" : "form");
      if (etat === "refus") onRefus();
      else if (etat !== "verification") setSouci(message(r) ?? t("expiree"));
    });
  };
  return (
    <>
      <div className={css.zone}>
        <fieldset className={css.essai}>
          <legend>{t("essai")}</legend>
          {(Object.keys(CARTES) as Carte[]).map((c) => (
            <label key={c}>
              <input type="radio" name="reponse" value={c} checked={carte === c} onChange={() => setCarte(c)} />
              {t(`cartes.${c}`)}
            </label>
          ))}
        </fieldset>
        <Discretion />
      </div>
      <Souci>{souci}</Souci>
      {children({ payer: () => envoyer("non"), pret: phase === "form" })}
      {phase === "form" ? null : (
        <ParDessus>{phase === "attente" ? <EnCours /> : <Verification total={total} fin4={CARTES[carte]} approuver={() => envoyer("oui")} annuler={() => setPhase("form")} />}</ParDessus>
      )}
    </>
  );
}
