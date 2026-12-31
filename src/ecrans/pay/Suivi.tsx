"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { route } from "@/routes";
import { suivre } from "@/server/actions/pay";
import { suivreLicence } from "@/server/actions/pay-ecole";
import { BoutonLien } from "@/ui";
import { EnCours } from "./Caisse/Etapes";
import type { Offre } from "./prix";

/** PayAttente sur la vraie route : demande au serveur si le paiement est confirmé, toutes les deux secondes, puis moins souvent. */
export function Suivi({ session, offre }: { session: string; offre: Offre | "licence" }) {
  const t = useTranslations("pay.PayAttente");
  const router = useRouter();
  const [essais, setEssais] = useState(0);
  useEffect(() => {
    let vivant = true;
    const m = setTimeout(
      async () => {
        const r = await (offre === "licence" ? suivreLicence({ session }) : suivre({ session, offre })).catch(() => null);
        if (!vivant) return;
        // La page relit tout : c'est elle qui choisit l'écran, d'après la base.
        if (r?.etat === "ok" && r.donnees.etat !== "attente") router.refresh();
        setEssais((n) => n + 1);
      },
      essais < 10 ? 2000 : 8000,
    );
    return () => {
      vivant = false;
      clearTimeout(m);
    };
  }, [essais, session, offre, router]);
  return (
    <EnCours lent={essais >= 10}>
      {essais >= 10 ? (
        <BoutonLien variante="s" href={route(offre === "licence" ? "EcoLicence" : offre === "pro" ? "PrfAbonnement" : "AboGestion")}>
          {t("retour")}
        </BoutonLien>
      ) : null}
    </EnCours>
  );
}
