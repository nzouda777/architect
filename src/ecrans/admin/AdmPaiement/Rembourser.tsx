"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { BoutonLien, Carte, Champ, ChoixCartes, Liste, Texte, Titre } from "@/ui";

const RAISONS = ["change_avis", "double_paiement", "panne"] as const;

/** L'action de rembourser est à l'agent `paiement` : le bouton mène à la route prévue, et rien n'est encore remboursé. */
export function Rembourser({ id, total }: { id: string; total: string }) {
  const t = useTranslations("admin.AdmPaiement");
  const [part, setPart] = useState<"tout" | "partie">("tout");
  const [montant, setMontant] = useState("");
  return (
    <Carte>
      <Titre niveau={2}>{t("rembourser")}</Titre>
      <ChoixCartes
        etiquette={t("montant")}
        min={130}
        valeur={part}
        onChange={setPart}
        options={[
          { valeur: "tout", texte: t("tout"), detail: total },
          { valeur: "partie", texte: t("partie"), detail: t("saisir") },
        ]}
      />
      {part === "partie" ? <Champ etiquette={t("montant")} name="montant" inputMode="decimal" autoComplete="off" value={montant} onChange={(e) => setMontant(e.target.value)} /> : null}
      <Liste etiquette={t("raison")} name="raison">
        {RAISONS.map((r) => (
          <option key={r} value={r}>
            {t(`raisons.${r}`)}
          </option>
        ))}
      </Liste>
      <BoutonLien variante="r" grand bloc href={route("AdmRembourse", { id })}>
        {t("rembourser")}
      </BoutonLien>
      <Texte taille={15} gris>
        {t("prevenu")}
      </Texte>
    </Carte>
  );
}
