"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { entrerParCode } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Lien, Rang, RondIcone, Texte, Titre } from "@/ui";
import { cx } from "@/ui/cx";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import cases from "../CptDouble/CptDouble.module.css";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : le code reçu par courriel après le mot de passe. Les cases sont celles de CptDouble. */
export function CptCode({ courriel, console, equipe }: { courriel: string; /** Entrée par `/magicboard` : on y revient pour recommencer. */ equipe?: boolean; /** Aucun service de courriel : le code est dans la console du serveur. */ console?: boolean }) {
  const t = useTranslations("cpt.CptCode");
  const message = useMessage();
  const [code, setCode] = useState("");
  const { envoyer, enCours, reponse, donnees } = useEnvoi(entrerParCode);
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t.rich(console ? "texteConsole" : "texte", { adresse: courriel, courriel: (mots) => <strong>{mots}</strong> })}</Texte>
      <form action={envoyer} className={commun.form} onSubmit={() => setTimeout(() => setCode(""))}>
        {equipe ? <input type="hidden" name="equipe" value="1" /> : null}
        <div className={cases.cases}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={cx(cases.case, code[i] && cases.pleine)} aria-hidden="true">
              {code[i]}
            </span>
          ))}
          <input className={cases.champ} aria-label={t("code")} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </div>
        <Bouton type="submit" grand bloc enCours={enCours}>
          {t("entrer")}
        </Bouton>
      </form>
      <Souci>{donnees?.etat === "faux" || reponse?.etat === "invalide" ? t("faux") : message(reponse)}</Souci>
      <Lien href={equipe ? "/magicboard" : route("CptConnexion")}>{t("autre")}</Lien>
    </CarteCentree>
  );
}
