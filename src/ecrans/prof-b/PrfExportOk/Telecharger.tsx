"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { Bouton, Note } from "@/ui";

type Etat = "repos" | "enCours" | "fait" | "absent" | "attendre" | "session" | "echec";
const REFUS: Record<number, Etat> = { 401: "session", 404: "absent", 429: "attendre" };

/** Le fichier est lu ici, puis remis au navigateur : un refus se dit dans la page, au lieu d'ouvrir une page vide. */
export function Telecharger({ adresse, nom, children }: { adresse: string; nom: string; children: ReactNode }) {
  const t = useTranslations("prof-b.PrfExportOk");
  const [etat, setEtat] = useState<Etat>("repos");
  const prendre = async () => {
    setEtat("enCours");
    try {
      const r = await fetch(adresse, { cache: "no-store" });
      if (!r.ok) return setEtat(REFUS[r.status] ?? "echec");
      const url = URL.createObjectURL(await r.blob());
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = nom;
      lien.click();
      // Safari lit l'adresse après le clic.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setEtat("fait");
    } catch {
      setEtat("echec");
    }
  };
  return (
    <>
      <Bouton variante="y" grand enCours={etat === "enCours"} onClick={() => void prendre()}>
        {children}
      </Bouton>
      {etat === "fait" ? (
        <Note ton="reussite" annonce>
          {t("fait")}
        </Note>
      ) : null}
      <Souci>{etat === "absent" || etat === "attendre" || etat === "session" || etat === "echec" ? t(`refus.${etat}`) : null}</Souci>
    </>
  );
}
