"use client";

import { ConfirmerCourriel } from "@/ecrans/cpt/Courriel/ConfirmerCourriel";
import { CoqueEspace } from "@/ui";
import type { CadreEcole } from "../types";

export const EcoCourriel = ({ utilisateur }: CadreEcole) => (
  <CoqueEspace espace="ecole" utilisateur={utilisateur}>
    <ConfirmerCourriel espace="ecole" />
  </CoqueEspace>
);
