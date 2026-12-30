"use client";

import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import type { CoursVue, LigneVue, TypeVue } from "./contrats";
import { useLancer, type FauteVue, type GestesIA } from "./gestes";

/**
 * Les lignes d'une proposition, corrigées à l'écran puis enregistrées. Le serveur refait tous les contrôles ; ses refus reviennent ici.
 * Sans `gestes` (maquette), tout reste dans l'écran.
 */
export function useLignes(v: TypeVue, gestes: GestesIA | undefined, dire: (cle: "change" | "retire") => string) {
  const router = useRouter();
  const [lignes, setLignes] = useState<LigneVue[]>(v.lignes);
  const [fautes, setFautes] = useState<FauteVue[]>([]);
  const [valide, setValide] = useState(v.etat === "valide");
  const envoi = useLancer();
  const { demander, lancer, setSouci } = envoi;

  const envoyer = (l: readonly LigneVue[]) => (gestes && v.tache ? demander(gestes.corriger, { tache: v.tache, lignes: l.map(({ id, a, b, choix, explication, garde, validee }) => ({ id, a, b, choix, explication, garde, validee })) }) : null);
  /** Rend ce que le serveur a gardé, ou `false`. */
  const garder = async (l: readonly LigneVue[]): Promise<boolean> => {
    if (!gestes) return true;
    const r = await envoyer(l);
    if (!r) return false;
    if (r.etat === "change") {
      setSouci(dire("change"));
      return false;
    }
    setFautes(r.fautes);
    const refusees = new Set(r.fautes.map((f) => f.ligne));
    if (refusees.size) setLignes((x) => x.map((y) => (refusees.has(y.id) ? { ...y, validee: false } : y)));
    return r.fautes.length === 0;
  };
  /** Change une ligne à l'écran. Un mot changé demande une nouvelle validation de la ligne et du jeu. */
  const changer = (id: string, avec: Partial<LigneVue>) => {
    const n = lignes.map((l) => (l.id === id ? { ...l, ...avec, ...("a" in avec || "b" in avec || "choix" in avec || "explication" in avec ? { doute: "corrigee" as const, validee: false } : {}) } : l));
    setLignes(n);
    if (!("validee" in avec)) setValide(false);
    return n;
  };
  // Quitter un champ enregistre sans rien bloquer : le clic qui a fait quitter le champ doit compter. Les envois se suivent, dans l'ordre.
  const file = useRef<Promise<unknown>>(Promise.resolve());
  const suivre = useCallback(<T,>(f: () => Promise<T>): Promise<T> => {
    const p = file.current.then(f, f);
    file.current = p.catch(() => undefined);
    return p;
  }, []);
  const enregistrer = (l: readonly LigneVue[] = lignes) => void suivre(() => garder(l));
  const valider = (ensuite?: (jeu: string) => void) => {
    if (!gestes || !v.tache) return setValide(true);
    const tache = v.tache;
    lancer(async () => {
      if (!(await suivre(() => garder(lignes)))) return;
      const r = await demander(gestes.valider, { tache });
      if (r?.etat === "fautes") setFautes(r.fautes);
      else if (r && r.etat !== "valide") setSouci(dire(r.etat));
      else if (r) {
        setValide(true);
        setFautes([]);
        if (ensuite) ensuite(r.jeu);
        else router.refresh();
      }
    });
  };
  const devalider = () => {
    if (!gestes || !v.tache) return setValide(false);
    const tache = v.tache;
    lancer(async () => {
      if (!(await demander(gestes.devalider, { tache }))) return;
      setValide(false);
      router.refresh();
    });
  };
  const autre = () => {
    if (!gestes || !v.tache) return;
    const tache = v.tache;
    lancer(async () => {
      if (!(await suivre(() => garder(lignes)))) return;
      if (await demander(gestes.autre, { tache })) router.refresh();
    });
  };
  return { ...envoi, lignes, fautes, valide, changer, enregistrer, valider, devalider, autre };
}
/** Une proposition se rouvre à neuf quand ses lignes ou son état changent sur le serveur. */
export const cleProposition = (c: Pick<CoursVue, "id">, v: TypeVue): string => `${c.id}:${v.type}:${v.tache ?? ""}:${v.etat}:${v.lignes.map((l) => l.id).join(",")}`;
