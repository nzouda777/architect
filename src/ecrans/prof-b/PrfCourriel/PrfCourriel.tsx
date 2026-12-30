"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { confirmerCourriel } from "@/server/actions/prof-b";
import { Bouton, BoutonLien, Carte, EntetePage, Lien, Rang, Texte } from "@/ui";
import commun from "../commun.module.css";

/** Ouvre le lien reçu à la nouvelle adresse. Rien ne change avant « Confirmer » : un antivirus qui ouvre le lien ne consomme rien. */
export function PrfCourriel({ prof }: { prof: Prof }) {
  const t = useTranslations("prof-b.PrfCourriel");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(confirmerCourriel);
  const [jeton, setJeton] = useState<string | null>(null);
  const lu = useRef(false);
  useEffect(() => {
    if (lu.current) return;
    lu.current = true;
    const venu = new URLSearchParams(window.location.hash.slice(1)).get("jeton") ?? "";
    window.history.replaceState(null, "", window.location.pathname);
    setJeton(venu);
  }, []);
  const etat = donnees?.etat ?? (jeton === "" ? "mort" : null);
  const page = (titre: string, texte: string, suite: ReactNode) => (
    <CoqueProf prof={prof}>
      <EntetePage retour={<Lien href={route("PrfCompte")}>{t("retour")}</Lien>} titre={titre} />
      <div className={commun.etroit}>
        <Carte>
          <Texte taille={16}>{texte}</Texte>
          {suite}
        </Carte>
      </div>
    </CoqueProf>
  );
  if (etat)
    return page(
      t(etat),
      donnees?.etat === "fait" ? t("faitTexte", { adresse: donnees.adresse }) : t(etat === "prise" ? "priseTexte" : "mortTexte"),
      <Rang>
        <BoutonLien href={route("PrfCompte")}>{t("retour")}</BoutonLien>
      </Rang>,
    );
  return page(
    t("titre"),
    t("texte"),
    <form method="post" noValidate onSubmit={soumettre(envoyer)} className={form.form}>
      <input type="hidden" name="jeton" value={jeton ?? ""} />
      <Rang>
        <Bouton type="submit" enCours={enCours} disabled={!jeton}>
          {t("confirmer")}
        </Bouton>
      </Rang>
      <Souci>{message(reponse)}</Souci>
    </form>,
  );
}
