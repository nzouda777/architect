"use client";

import { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import s from "./Attente.module.css";

// Montre que le site travaille. Rien au repos : les maquettes restent identiques.
// Un bouton occupé porte déjà `aria-busy` (`Bouton.tsx`). Ici : les liens, puis les pages ouvertes par le code.

/** Dans un lien : une marque invisible tant que la page suivante n'est pas là. `Attente.module.css` en tire la roue et la barre. */
export function MarqueAttente() {
  const { pending } = useLinkStatus();
  return pending ? <span className={s.marque} data-attente="" aria-hidden="true" /> : null;
}

/** Un lien qui recharge tout le navigateur (page de paiement). La marque s'efface si la personne revient en arrière. */
export function MarqueDepart() {
  const [parti, setParti] = useState(false);
  const poser = useCallback((e: HTMLSpanElement | null) => {
    const lien = e?.closest("a");
    if (!lien) return;
    const partir = (c: MouseEvent) => {
      if (!c.defaultPrevented && c.button === 0 && !c.metaKey && !c.ctrlKey && !c.shiftKey && !c.altKey) setParti(true);
    };
    const revenir = () => setParti(false);
    lien.addEventListener("click", partir);
    window.addEventListener("pageshow", revenir);
    return () => {
      lien.removeEventListener("click", partir);
      window.removeEventListener("pageshow", revenir);
    };
  }, []);
  return <span ref={poser} className={parti ? s.marque : s.rien} data-attente={parti ? "" : undefined} aria-hidden="true" />;
}

/** À la place de `router.push` : la barre reste visible jusqu'à l'arrivée de la page. */
export function useNavigation(): { pousser: (adresse: string) => void; part: boolean } {
  const router = useRouter();
  const [part, partir] = useTransition();
  useEffect(() => {
    if (!part) return;
    const racine = document.documentElement;
    racine.dataset.attente = "";
    return () => {
      delete racine.dataset.attente;
    };
  }, [part]);
  const pousser = useCallback((adresse: string) => partir(() => router.push(adresse)), [router]);
  return { pousser, part };
}

/** La barre du haut, une seule pour tout le site. */
export const BarreAttente = () => <div className={s.barre} data-barre-attente="" aria-hidden="true" />;
