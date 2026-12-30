import type { Metadata } from "next";
import { messages } from "@/messages";

/** Titre d'onglet d'une page privée, qui ne va jamais dans un moteur de recherche. `ecran` : nom de l'écran dans son lot. */
export function titre(lot: "cpt" | "sys" | "admin" | "fam" | "ecole", ecran: string): Metadata {
  const trouve = (messages[lot] as Record<string, { ongletTitre?: string } | undefined>)[ecran]?.ongletTitre;
  if (!trouve) throw new Error(`Titre d'onglet manquant : ${lot}.${ecran}`);
  return { title: trouve, robots: { index: false, follow: false } };
}
