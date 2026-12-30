import type { ReactNode } from "react";
import { Textes } from "@/i18n/Textes";

/** Les textes de la panne et de la page absente. Aucune donnée ici : chaque page contrôle son accès. */
export default function Eleve({ children }: { children: ReactNode }) {
  return <Textes lots={["eleve"]}>{children}</Textes>;
}
