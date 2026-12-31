"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { TEMOIN } from "@/jeux/hors/temoin";
import { route } from "@/routes";

/** Cet appareil garde-t-il des jeux ? Sans cela, rien de plus n'est téléchargé. */
const garde = () => {
  try {
    return localStorage.getItem(TEMOIN) !== null;
  } catch {
    return false;
  }
};

/** L'élève de la page ouverte. */
let present: string | null = null;

/** Dans tout l'espace élève : efface les jeux d'un autre élève, et envoie les parties de celui-ci dès que le réseau est là. */
export function Appareil({ cle }: { cle: string }) {
  const chemin = usePathname();
  // L'écran hors ligne le fait lui-même, pour dire ce qui est arrivé.
  const ici = chemin === route("ElvHors");
  useEffect(() => {
    present = cle;
  }, [cle]);
  useEffect(() => {
    if (ici) return;
    const passer = () => {
      if (garde()) void import("@/jeux/hors/appareil").then(async (a) => (await a.ranger(cle), await a.envoyer(cle))).catch(() => null);
    };
    passer();
    addEventListener("online", passer);
    return () => removeEventListener("online", passer);
  }, [cle, ici]);
  return null;
}

/** Avant de fermer la session : envoyer, puis ne rien laisser. */
export async function viderAppareil(): Promise<void> {
  if (present && garde()) await (await import("@/jeux/hors/appareil")).partir(present);
}
