"use client";

import type { ReactNode } from "react";
import { Bouton } from "@/ui";

/** L'adresse rend un fichier joint : la page reste ouverte pendant le téléchargement. */
export const Telecharger = ({ adresse, children }: { adresse: string; children: ReactNode }) => (
  <Bouton variante="y" grand onClick={() => window.location.assign(adresse)}>
    {children}
  </Bouton>
);
