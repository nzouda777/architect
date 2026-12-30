"use client";

import type { ReactNode } from "react";
import type { ActionServeur } from "@/server/acces/cadre";
import { Bouton, type VarianteBouton } from "@/ui";
import commun from "./commun.module.css";
import { Souci } from "./Commun";
import { useEnvoi, useMessage } from "./useEnvoi";

/** Un bouton qui lance une action, avec ses champs cachés. Pour une page rendue par le serveur. */
export function FormAction({ action, champs = {}, variante, bloc, grand, children }: { action: ActionServeur<unknown>; champs?: Record<string, string>; variante?: VarianteBouton; bloc?: boolean; grand?: boolean; children: ReactNode }) {
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(action);
  return (
    <form action={envoyer} className={commun.form}>
      {Object.entries(champs).map(([nom, valeur]) => (
        <input key={nom} type="hidden" name={nom} value={valeur} />
      ))}
      <Bouton type="submit" variante={variante} bloc={bloc} grand={grand} enCours={enCours}>
        {children}
      </Bouton>
      <Souci>{message(reponse)}</Souci>
    </form>
  );
}
