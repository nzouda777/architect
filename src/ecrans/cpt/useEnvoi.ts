"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import type { ActionServeur, Reponse } from "@/server/acces/cadre";

/** Relie un formulaire à une action serveur. `etat` : ce que l'action a répondu. */
export function useEnvoi<D>(action: ActionServeur<D>) {
  const [reponse, envoyer, enCours] = useActionState<Reponse<D> | null, FormData>(action, null);
  return { reponse, envoyer, enCours, donnees: reponse?.etat === "ok" ? reponse.donnees : null };
}

/** Message commun d'un refus. `null` : rien à dire, ou l'écran a son propre message. */
export function useMessage() {
  const t = useTranslations("cpt.commun.erreurs");
  return (r: Reponse<unknown> | null): string | null => {
    switch (r?.etat) {
      case "erreur":
        return t("erreur", { numero: r.numero });
      case "bloque":
        return t("bloque", { minutes: Math.max(1, Math.ceil(r.attendreSecondes / 60)) });
      case "session":
      case "verification":
      case "confirmation":
        return t("session");
      case "entretien":
        return t("entretien");
      case "refuse":
        return t("refuse");
      case "invalide":
        return t("invalide");
      default: {
        const d = r?.etat === "ok" ? r.donnees : null;
        const etat = d && typeof d === "object" && "etat" in d ? d.etat : null;
        return etat === "arrete" || etat === "entretien" || etat === "absent" || etat === "deja_un_compte" || etat === "compte_ferme" || etat === "sans_courriel" ? t(etat) : etat === "invalide" ? t("courriel") : null;
      }
    }
  };
}
