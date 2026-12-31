"use client";

import { useEffect, useState } from "react";
import { ouvrirCarte } from "@/server/actions/pay";
import type { Encaisse } from "./Caisse/Caisse";
import type { Offre } from "./prix";

type Reponse = Awaited<ReturnType<typeof ouvrirCarte>>;
/** Demande au serveur une session pour enregistrer une carte, ou pour régler un retard. Deux demandes pareilles rendent la même. */
export function useSessionCarte(encaisse: Encaisse, offre: Offre, but: "carte" | "regler") {
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const actif = encaisse !== null && encaisse.genre !== "ferme";
  useEffect(() => {
    if (!actif) return;
    let vivant = true;
    void ouvrirCarte({ offre, but }).then((r) => {
      if (vivant) setReponse(r);
    });
    return () => {
      vivant = false;
    };
  }, [actif, offre, but]);
  const d = reponse?.etat === "ok" ? reponse.donnees : null;
  return { reponse, secret: d?.etat === "prete" ? d.secret : null, souci: encaisse?.genre === "ferme" ? ("ferme" as const) : d && d.etat !== "prete" ? d.etat : null };
}
