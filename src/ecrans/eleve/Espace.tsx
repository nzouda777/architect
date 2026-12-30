"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { REGLAGES, type Reglages } from "./reglages";
import { lire, taire } from "./voix";
import css from "./Espace.module.css";

interface Contexte {
  reglages: Reglages;
  /** Applique tout de suite à l'écran. `version` : celle rendue par l'action `regler`, ou rien pendant l'envoi. */
  appliquer: (r: Reglages, version?: number) => void;
}
const Ici = createContext<Contexte>({ reglages: REGLAGES, appliquer: () => {} });
/** Les réglages de l'élève, pour les jeux aussi : `temps` (plus de temps pour répondre), `sons`, `calme`, `voix`. */
export const useReglages = () => useContext(Ici);

// Changés dans cet onglet : plus récents que ceux d'une page gardée par le bouton « Précédent », jusqu'à ce que le serveur en donne de
// plus neufs, par exemple après un changement sur un autre appareil. Un autre élève a une autre clé.
let recents: { cle: string; version: number; reglages: Reglages } | null = null;
const abonnes = new Set<() => void>();
const abonner = (f: () => void) => (abonnes.add(f), () => void abonnes.delete(f));

/** Autour de chaque écran de l'espace élève. Les réglages viennent du serveur avec la page : ils sont là dès le premier affichage. */
export function Espace({ cle, version, reglages: depart, children }: { cle: string; version: number; reglages: Reglages; children: ReactNode }) {
  const lus = useSyncExternalStore(abonner, () => recents, () => null);
  const reglages = lus?.cle === cle && lus.version >= version ? lus.reglages : depart;
  const appliquer = useCallback(
    (r: Reglages, v = Infinity) => {
      recents = { cle, version: v, reglages: r };
      abonnes.forEach((f) => f());
    },
    [cle],
  );
  const zone = useRef<HTMLDivElement>(null);
  useLecture(zone, reglages.voix);
  const valeur = useMemo(() => ({ reglages, appliquer }), [reglages, appliquer]);
  return (
    <div
      ref={zone}
      className={css.espace}
      data-lettres={reglages.lettres || undefined}
      data-contraste={reglages.contraste || undefined}
      data-calme={reglages.calme || undefined}
      data-taille={reglages.taille === "normale" ? undefined : reglages.taille}
    >
      <Ici.Provider value={valeur}>{children}</Ici.Provider>
    </div>
  );
}

/** Lit à voix haute ce qui porte `data-lire`, à l'ouverture de l'écran puis à chaque changement. */
function useLecture(zone: { current: HTMLDivElement | null }, actif: boolean) {
  useEffect(() => {
    const e = zone.current;
    if (!actif || !e) return;
    let dernier = "";
    const dire = async () => {
      const texte = [...e.querySelectorAll<HTMLElement>("[data-lire]")].map((x) => x.innerText.replace(/\s*\n\s*/g, ". ")).join(". ");
      if (!texte || texte === dernier) return;
      dernier = texte;
      if ((await lire(texte)) !== "attend_un_geste") return;
      // Un navigateur ne parle pas avant un premier geste : on lit alors au premier geste.
      const reprendre = () => (oublier(), void lire(texte));
      const oublier = () => (removeEventListener("pointerup", reprendre), removeEventListener("keyup", reprendre));
      addEventListener("pointerup", reprendre);
      addEventListener("keyup", reprendre);
      arrets.push(oublier);
    };
    const arrets: (() => void)[] = [];
    const o = new MutationObserver(() => void dire());
    o.observe(e, { childList: true, subtree: true, characterData: true });
    void dire();
    return () => {
      o.disconnect();
      arrets.forEach((f) => f());
      taire();
    };
  }, [zone, actif]);
}

const jamais = () => () => {};
/** Faux tant que la page n'est pas prête. Un bouton qui en dépend le montre, au lieu de perdre le geste. */
export const usePret = () => useSyncExternalStore(jamais, () => true, () => false);
