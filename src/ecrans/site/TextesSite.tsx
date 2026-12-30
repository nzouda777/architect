import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { messages } from "@/messages";

export type EcranSite = keyof typeof messages.site;

/**
 * Envoie au navigateur les textes des seuls écrans nommés : les documents juridiques, l'aide et les aperçus restent sur le serveur.
 * `jeux` : la page contient un jeu. `formulaire` : elle a besoin des messages d'erreur communs.
 */
export function TextesSite({ ecrans = [], jeux, formulaire, children }: { ecrans?: readonly EcranSite[]; jeux?: boolean; formulaire?: boolean; children: ReactNode }) {
  const site = Object.fromEntries(ecrans.map((e) => [e, messages.site[e]]));
  return (
    <NextIntlClientProvider messages={{ commun: messages.commun, site, ...(jeux ? { jeux: messages.jeux } : {}), ...(formulaire ? { cpt: { commun: messages.cpt.commun } } : {}) }}>
      {children}
    </NextIntlClientProvider>
  );
}
