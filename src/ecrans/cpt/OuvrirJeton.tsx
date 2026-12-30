"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ActionServeur, Reponse } from "@/server/acces/cadre";
import { Attente, CarteCentree } from "@/ui";

/**
 * Lit le jeton dans le fragment de l'adresse (`#jeton=…`), l'efface de la barre, puis l'envoie par POST.
 * Un antivirus qui ouvre l'adresse sans exécuter la page ne voit même pas le jeton ; un `GET` ne consomme rien.
 */
export function OuvrirJeton<R>({ action, sansJeton, rendu }: { action: ActionServeur<R>; sansJeton: ReactNode; rendu: (reponse: Reponse<unknown>, jeton: string) => ReactNode }) {
  const t = useTranslations("cpt.commun");
  const [reponse, envoyer] = useActionState<Reponse<unknown> | null, { jeton: string }>(action, null);
  const [jeton, setJeton] = useState<string | null>(null);
  const parti = useRef(false);
  useEffect(() => {
    if (parti.current) return;
    parti.current = true;
    const lu = new URLSearchParams(window.location.hash.slice(1)).get("jeton") ?? "";
    window.history.replaceState(null, "", window.location.pathname);
    startTransition(() => {
      setJeton(lu);
      if (lu) envoyer({ jeton: lu });
    });
  }, [envoyer]);
  if (jeton === "") return sansJeton;
  if (jeton && reponse) return rendu(reponse, jeton);
  return (
    <CarteCentree>
      <Attente texte={t("ouverture")} />
    </CarteCentree>
  );
}
