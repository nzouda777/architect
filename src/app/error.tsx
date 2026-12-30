"use client";

import { SitPanne } from "@/ecrans/sys/SitPanne/SitPanne";

/** Une page a échoué. Aucun détail de l'erreur n'est montré ni envoyé. */
export default function Panne({ reset }: { error: Error; reset: () => void }) {
  return <SitPanne reessayer={reset} />;
}
