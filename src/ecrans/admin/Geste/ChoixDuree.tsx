"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Champ, Liste } from "@/ui";

const DUREES = ["un_mois", "trois_mois", "un_an", "date"] as const;

/** La durée d'un cadeau : trois choix simples, ou un dernier jour. Une fin est toujours demandée. */
export function ChoixDuree({ premier, dernier }: { premier: string; dernier: string }) {
  const t = useTranslations("admin.Geste");
  const [duree, setDuree] = useState<(typeof DUREES)[number]>("un_mois");
  return (
    <>
      <Liste etiquette={t("duree")} name="duree" value={duree} onChange={(e) => setDuree(e.target.value as typeof duree)}>
        {DUREES.map((x) => (
          <option key={x} value={x}>
            {t(`durees.${x}`)}
          </option>
        ))}
      </Liste>
      {duree === "date" ? <Champ etiquette={t("dernierJour")} name="date" type="date" min={premier} max={dernier} required /> : null}
    </>
  );
}
