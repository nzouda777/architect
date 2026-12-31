"use client";

import { CheckoutElementsProvider, PaymentElement, useCheckoutElements } from "@stripe/react-stripe-js/checkout";
import type { Appearance, Stripe } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { Attente } from "@/ui";
import css from "./Caisse.module.css";
import type { CaisseProps } from "./Caisse";
import { Discretion } from "./ChampsExemple";
import { EnCours, ParDessus } from "./Etapes";

// Les champs de carte de Stripe, dans son propre cadre. Stripe.js ne se charge qu'ici, sur les pages de paiement.
const charges = new Map<string, Promise<Stripe | null>>();
const charger = (cle: string) => {
  const p = charges.get(cle) ?? loadStripe(cle, { locale: "fr-CA" });
  charges.set(cle, p);
  return p;
};

/** Les couleurs, la taille et les coins de la maquette. */
const appearance: Appearance = {
  theme: "stripe",
  variables: { colorPrimary: "#2340C8", colorText: "#141B3D", colorTextPlaceholder: "#666E92", colorDanger: "#A32E0E", colorBackground: "#FFFFFF", fontFamily: "Figtree, system-ui, sans-serif", fontSizeBase: "17px", borderRadius: "13px", spacingUnit: "4px" },
  rules: { ".Input": { border: "2px solid #AEB8E6", boxShadow: "none", padding: "13px 14px" }, ".Input--invalid": { border: "2px solid #C8401A", boxShadow: "none" }, ".Label": { fontWeight: "700", fontSize: "16px" }, ".Tab": { border: "2px solid #C9D0F5", boxShadow: "none" }, ".Tab--selected": { borderColor: "#2340C8", backgroundColor: "#EDF0FF", color: "#141B3D" } },
};

export const CaisseStripe = ({ cle, ...p }: CaisseProps & { secret: string; cle: string }) => (
  <CheckoutElementsProvider stripe={charger(cle)} options={{ clientSecret: p.secret, elementsOptions: { appearance } }}>
    <Champs {...p} />
  </CheckoutElementsProvider>
);

function Champs({ secret, onRefus, vers, children }: CaisseProps & { secret: string }) {
  const t = useTranslations("pay.Caisse");
  const etat = useCheckoutElements();
  const [enCours, setEnCours] = useState(false);
  const [souci, setSouci] = useState<string | null>(null);
  if (etat.type === "error")
    return (
      <>
        <Souci>{t("indisponible")}</Souci>
        {children({ payer: () => undefined, pret: false })}
      </>
    );
  if (etat.type === "loading")
    return (
      <>
        <Attente texte={t("chargement")} />
        {children({ payer: () => undefined, pret: false })}
      </>
    );
  const { checkout } = etat;
  const payer = async () => {
    if (enCours) return;
    setSouci(null);
    setEnCours(true);
    try {
      // La banque peut ouvrir sa fenêtre pendant cet appel. Le plus souvent, Stripe envoie ensuite à la page de retour.
      const r = await checkout.confirm();
      if (r.type === "success") return window.location.assign(vers(secret.split("_secret_")[0]!));
      setEnCours(false);
      if (r.error.code === "paymentFailed") onRefus();
      // Un champ à corriger : Stripe le dit déjà sous le champ, dans son cadre.
      else setSouci(t("corriger"));
    } catch {
      setEnCours(false);
      setSouci(t("indisponible"));
    }
  };
  return (
    <>
      <div className={css.zone}>
        <PaymentElement options={{ layout: "tabs" }} />
        <Discretion />
      </div>
      <Souci>{souci}</Souci>
      {children({ payer: () => void payer(), pret: !enCours })}
      {enCours ? (
        <ParDessus>
          <EnCours />
        </ParDessus>
      ) : null}
    </>
  );
}
