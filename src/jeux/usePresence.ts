"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Coequipier } from "./equipe";

// Dit « je suis là » et demande où en est l'équipe. Une route, pas une action : Next.js enverrait les actions l'une derrière l'autre,
// et les gestes du jeu attendraient.

const TOUTES_LES = 4000;
export interface EtatEquipe {
  membres: Coequipier[];
  dites: { id: string; membre: string; phrase: string }[];
}
export function usePresence(equipe: string | null, depart: EtatEquipe | null) {
  const [etat, setEtat] = useState(depart);
  const [coupe, setCoupe] = useState(false);
  const enRoute = useRef(false);

  const demander = useCallback(async () => {
    if (!equipe || enRoute.current) return;
    enRoute.current = true;
    try {
      const r = await fetch(`/eleve/equipes/${equipe}/presence`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      if (r.ok) setEtat((await r.json()) as EtatEquipe);
      setCoupe(!r.ok);
    } catch {
      setCoupe(true);
    } finally {
      enRoute.current = false;
    }
  }, [equipe]);

  useEffect(() => {
    if (!equipe) return;
    const premier = setTimeout(() => void demander());
    const m = setInterval(() => void demander(), TOUTES_LES);
    // Fermer la page libère les autres tout de suite. Sans ce signal, ils attendraient jusqu'à une minute et demie.
    const partir = () => void fetch(`/eleve/equipes/${equipe}/presence`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ parti: true }) }).catch(() => {});
    const revenir = (e: PageTransitionEvent) => e.persisted && void demander();
    addEventListener("pagehide", partir);
    addEventListener("pageshow", revenir);
    return () => {
      clearTimeout(premier);
      clearInterval(m);
      removeEventListener("pagehide", partir);
      removeEventListener("pageshow", revenir);
    };
  }, [equipe, demander]);
  return { etat, coupe, demander };
}
