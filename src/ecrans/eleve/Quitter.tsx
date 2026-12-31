"use client";

import type { ReactNode } from "react";
import { FormAction } from "@/ecrans/cpt/FormAction";
import type { ActionServeur } from "@/server/acces/cadre";
import { quitterEleve } from "@/server/actions/cpt";
import { viderAppareil } from "./Appareil";

const quitter: ActionServeur<unknown> = async (...d) => {
  await viderAppareil().catch(() => null);
  return quitterEleve(...d);
};
/** « Me déconnecter », pour l'élève : l'appareil est vidé d'abord. */
export const Quitter = ({ grand, children }: { grand?: boolean; children: ReactNode }) => (
  <FormAction action={quitter} variante="s" grand={grand}>
    {children}
  </FormAction>
);
