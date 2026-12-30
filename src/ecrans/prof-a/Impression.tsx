"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { encode } from "uqr";
import css from "./commun.module.css";

/** Code à scanner, dessiné dans le navigateur : le jeton ne passe par aucun service. */
export function Code({ texte, taille, nom }: { texte: string; taille: number; nom: string }) {
  const { data } = encode(texte, { border: 2, ecc: "M" });
  const n = data.length;
  const d = data.flatMap((l, y) => l.map((plein, x) => (plein ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={taille} height={taille} role="img" aria-label={nom} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#FFFFFF" />
      <path d={d} fill="#141B3D" />
    </svg>
  );
}

/**
 * Ce qui sort de l'imprimante, posé hors de la page : invisible à l'écran, seul sur le papier.
 * L'impression s'ouvre quand `de` change, donc une fois par réponse du serveur.
 */
export function Papier({ de, children }: { de: object; children: ReactNode }) {
  useEffect(() => {
    const attente = setTimeout(() => window.print(), 50);
    return () => clearTimeout(attente);
  }, [de]);
  return createPortal(<div className={css.papier}>{children}</div>, document.body);
}
