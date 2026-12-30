"use client";

import { ConfirmerCourriel } from "@/ecrans/cpt/Courriel/ConfirmerCourriel";
import { CoqueEspace } from "@/ui";
import type { CadreFamille } from "../types";

export const FamCourriel = ({ enfant, utilisateur }: CadreFamille) => (
  <CoqueEspace espace="famille" enfant={enfant} utilisateur={utilisateur}>
    <ConfirmerCourriel espace="famille" />
  </CoqueEspace>
);
