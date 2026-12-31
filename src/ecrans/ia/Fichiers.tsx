"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { NomTrouve } from "./contrats";
import { lireFichier } from "./gestes";
import css from "./Fichiers.module.css";

type Message = { cle: "lecture" | "lu" | "coupe" | "format" | "ancien" | "trop_gros" | "trop_long" | "macros" | "illisible" | "protege" | "vide" | "photo" | "photoEteinte" | "drive" | "panne"; bon?: boolean };
const RAISONS: readonly string[] = ["format", "ancien", "trop_gros", "trop_long", "macros", "illisible", "protege", "vide", "photo"];

/** Les trois boutons sous le texte : importer, photographier, et un troisième selon l'écran. Le texte lu revient dans la zone, jamais directement à l'IA. */
export function useFichier(adresse: string | undefined, recevoir: (texte: string) => void) {
  const [message, setMessage] = useState<Message | null>(null);
  const champ = useId();
  const lire = async (f: File | undefined) => {
    if (!f || !adresse) return;
    setMessage({ cle: "lecture", bon: true });
    const r = await lireFichier(adresse, f).catch(() => null);
    if (!r) return setMessage({ cle: "panne" });
    if (r.etat === "refus") return setMessage({ cle: RAISONS.includes(r.raison) ? (r.raison as Message["cle"]) : "illisible" });
    recevoir(r.texte);
    setMessage({ cle: r.coupe ? "coupe" : "lu", bon: true });
  };
  return { message, dire: (cle: Message["cle"]) => setMessage({ cle }), choisir: () => document.getElementById(champ)?.click(), champ, lire, occupe: message?.cle === "lecture" };
}
export function ChampFichier({ f, etiquette }: { f: ReturnType<typeof useFichier>; etiquette: string }) {
  const t = useTranslations("ia.fichier");
  return (
    <>
      <input id={f.champ} type="file" hidden aria-label={etiquette} accept=".docx,.pptx,.pdf,application/pdf" onChange={(e) => {
          const lu = e.target.files?.[0];
          // Vidé tout de suite : reprendre le même fichier après une correction doit marcher.
          e.target.value = "";
          void f.lire(lu);
        }}
      />
      <div aria-live="polite">{f.message ? <p className={f.message.bon ? css.bon : css.souci}>{t(f.message.cle)}</p> : null}</div>
    </>
  );
}

/** Où sont les noms trouvés. Reste à l'écran : rien n'a été enregistré. */
export function NomsTrouves({ noms }: { noms: readonly NomTrouve[] }) {
  const t = useTranslations("ia.noms");
  if (!noms.length) return null;
  return (
    <div role="alert" className={css.noms}>
      <strong className={css.nomsTitre}>{t("titre")}</strong>
      <p className={css.nomsTexte}>{t("texte")}</p>
      <ul className={css.nomsListe}>
        {noms.map((n, i) => (
          <li key={i}>
            <strong>{n.phrase ? t("phrase", { n: n.phrase }) : t("titreCours")}</strong> : {t(n.genre, { mot: n.mot })} <q>{n.extrait}</q>
          </li>
        ))}
      </ul>
    </div>
  );
}
