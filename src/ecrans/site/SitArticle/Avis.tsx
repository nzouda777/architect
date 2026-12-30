"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { route } from "@/routes";
import { donnerAvis } from "@/server/actions/site";
import { Aller, ChoixSegmente, Note } from "@/ui";
import type { Article } from "../SitAide/articles";

/** Oui ou non, sans nom ni courriel. Un seul avis par article et par visite de la page. */
export function Avis({ article }: { article: Article }) {
  const t = useTranslations("site.SitArticle");
  const [avis, setAvis] = useState<"" | "oui" | "non">("");
  const [etat, setEtat] = useState<"attente" | "recu" | "echec">("attente");
  const [enCours, commencer] = useTransition();

  function choisir(valeur: "" | "oui" | "non") {
    if (enCours || etat === "recu" || !valeur) return;
    setAvis(valeur);
    commencer(async () => {
      const r = await donnerAvis({ article, utile: valeur === "oui" }).catch(() => null);
      setEtat(r?.etat === "ok" ? "recu" : "echec");
      if (r?.etat !== "ok") setAvis("");
    });
  }
  const options = (["oui", "non"] as const).map((v) => ({ valeur: v, texte: t(v), disabled: etat === "recu" && v !== avis }));
  return (
    <>
      <Note icone="question">{t("question")}</Note>
      <ChoixSegmente<"" | "oui" | "non"> etiquette={t("avis")} options={options} valeur={avis} onChange={choisir} />
      {etat === "recu" ? (
        <Note ton="reussite" annonce>
          {t("merci")} {avis === "non" ? <Aller href={route("Contact")}>{t("ecrire")}</Aller> : null}
        </Note>
      ) : null}
      {etat === "echec" ? (
        <Note ton="alerte" annonce>
          {t("echec")}
        </Note>
      ) : null}
    </>
  );
}
