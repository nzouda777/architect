"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import type { ActionServeur, Reponse } from "@/server/acces/cadre";
import type { NomTrouve } from "./contrats";

/** Où en est une demande, telle que le serveur la raconte. */
type Fermee = { etat: "ferme"; raison: "cle" | "arret" | "budget" };
export type FauteVue = { code: string; ligne?: string; n?: number };
export interface GestesIA {
  deposer: ActionServeur<{ etat: "noms"; noms: NomTrouve[] } | { etat: "court" } | Fermee | { etat: "depose"; cours: string; tache: string }>;
  reanalyser: ActionServeur<{ etat: "deja" } | Fermee | { etat: "lance"; tache: string }>;
  suivre: ActionServeur<{ enCours: boolean }>;
  effacer: ActionServeur<{ etat: "efface" }>;
  preparer: ActionServeur<{ etat: "limite"; repart: string } | { etat: "manque" } | { etat: "retire" } | { etat: "deja" } | Fermee | { etat: "lance"; tache: string }>;
  corriger: ActionServeur<{ etat: "garde"; fautes: FauteVue[] } | { etat: "change" }>;
  autre: ActionServeur<{ etat: "fini" } | { etat: "ajoutee" }>;
  valider: ActionServeur<{ etat: "valide"; jeu: string } | { etat: "fautes"; fautes: FauteVue[] } | { etat: "retire" } | { etat: "change" }>;
  devalider: ActionServeur<{ etat: "fait" }>;
  /** L'équipe seulement. */
  envoyer?: ActionServeur<{ etat: "vide" } | { etat: "envoye"; nombre: number }>;
  /** StudioIA seulement. */
  notions?: ActionServeur<{ etat: "garde" } | { etat: "vide" }>;
  /** Route qui lit un fichier et rend son texte. */
  fichier: string;
}

/** Lance une action, garde le bouton occupé, et dit ce qui n'a pas marché. */
export function useLancer() {
  const t = useTranslations("ia.erreurs");
  const messageDe = useMessage();
  const [souci, setSouci] = useState<string | null>(null);
  const [occupe, demarrer] = useTransition();
  /** `null` : la demande n'est pas passée, le message est déjà écrit. */
  const demander = useCallback(
    async <D,>(action: ActionServeur<D>, entree: object): Promise<D | null> => {
      setSouci(null);
      const r: Reponse<D> | null = await action(entree).catch(() => null);
      if (r?.etat === "ok") return r.donnees;
      setSouci(messageDe(r) ?? t("panne"));
      return null;
    },
    [messageDe, t],
  );
  const lancer = useCallback((f: () => Promise<void>) => demarrer(f), []);
  return { souci, setSouci, occupe, demander, lancer };
}

const PAUSE_MS = 1500;
/** Attend la fin des tâches d'un cours, puis relit la page. */
export function useSuivi(cours: string | null, actif: boolean, suivre: GestesIA["suivre"] | undefined) {
  const router = useRouter();
  useEffect(() => {
    if (!cours || !actif || !suivre) return;
    let fini = false;
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    let pause = PAUSE_MS;
    const tour = async () => {
      const r = await suivre({ cours }).catch(() => null);
      if (fini) return;
      if (r?.etat === "ok" && !r.donnees.enCours) return router.refresh();
      // Session fermée ou droit perdu : la page le dira en se relisant.
      if (r && r.etat !== "ok" && r.etat !== "bloque") return router.refresh();
      pause = Math.min(pause * 1.3, 8000);
      minuterie = setTimeout(tour, pause);
    };
    minuterie = setTimeout(tour, 700);
    return () => {
      fini = true;
      clearTimeout(minuterie);
    };
  }, [cours, actif, suivre, router]);
}

const TAILLE_MAX = 20 * 1024 * 1024;
type Lu = { etat: "lu"; texte: string; coupe: boolean } | { etat: "refus"; raison: string };
/** Envoie un fichier et reçoit son texte. Le nom du fichier ne part pas : il peut porter celui d'un élève. */
export async function lireFichier(adresse: string, f: File): Promise<Lu | null> {
  if (f.size > TAILLE_MAX) return { etat: "refus", raison: "trop_gros" };
  const contenu = await new Promise<string>((oui, non) => {
    const l = new FileReader();
    l.onload = () => oui(String(l.result).replace(/^[^,]*,/, ""));
    l.onerror = () => non(new Error("lecture"));
    l.readAsDataURL(f);
  });
  const r = await fetch(adresse, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contenu }) });
  return r.ok ? ((await r.json()) as Lu) : null;
}
