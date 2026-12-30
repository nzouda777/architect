"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { verifier } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Lien, Note, Rang, RondIcone, Texte, Titre } from "@/ui";
import { cx } from "@/ui/cx";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";
import css from "./CptDouble.module.css";

export function CptDouble({ code: depart = "", suite, confirmer }: { code?: string; suite?: string; confirmer?: boolean }) {
  const t = useTranslations("cpt.CptDouble");
  const message = useMessage();
  const [code, setCode] = useState(depart);
  const { envoyer, enCours, reponse, donnees } = useEnvoi(verifier);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      {confirmer ? <Note annonce>{t("confirmer")}</Note> : null}
      <form action={envoyer} className={commun.form} onSubmit={() => setTimeout(() => setCode(""))}>
        {suite ? <input type="hidden" name="suite" value={suite} /> : null}
        <div className={css.cases}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={cx(css.case, code[i] && css.pleine)} aria-hidden="true">
              {code[i]}
            </span>
          ))}
          <input className={css.champ} aria-label={t("code")} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </div>
        <Bouton type="submit" grand bloc enCours={enCours}>
          {t("ouvrir")}
        </Bouton>
      </form>
      <Souci>{donnees?.etat === "faux" || reponse?.etat === "invalide" ? t("faux") : message(reponse)}</Souci>
      <Lien href={`${route("CptDouble")}?secours=1${suite ? `&suite=${encodeURIComponent(suite)}` : ""}`}>{t("sansTelephone")}</Lien>
    </CarteCentree>
  );
}
