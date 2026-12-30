"use client";

import { ElvPanne } from "@/ecrans/eleve/ElvPanne/ElvPanne";

/** Une page de l'élève a échoué. Aucun détail de l'erreur n'est montré ni envoyé. */
export default function Panne({ reset }: { error: Error; reset: () => void }) {
  return <ElvPanne reessayer={reset} />;
}
