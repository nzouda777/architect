"use client";

import { ChoixCartes, ChoixSegmente, Interrupteur, type Option } from "@/ui";

// Les contrôles d'un aperçu ne servent qu'à être vus : `Apercu` les rend inertes, et ils ne changent rien.
const rien = () => undefined;

export const SegmenteFige = (p: { etiquette: string; options: readonly string[]; choisi: number }) => (
  <ChoixSegmente etiquette={p.etiquette} options={p.options.map((texte) => ({ valeur: texte, texte }))} valeur={p.options[p.choisi] ?? ""} onChange={rien} />
);
export const CartesFigees = (p: { etiquette: string; options: readonly Option<string>[]; valeur: string }) => <ChoixCartes min={180} {...p} onChange={rien} />;
export const InterrupteurFige = ({ titre }: { titre: string }) => <Interrupteur titre={titre} actif onChange={rien} />;
