"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import form from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { rejoindreEcole } from "@/server/actions/pay";
import { Bouton, BoutonLien, Carte, Champ, Formulaire, Note, Pile, Rang, Texte, Titre } from "@/ui";
import css from "./PrfAbonnement.module.css";

/** « Entrer un code d'école » : le champ s'ouvre sur place. */
export function CodeEcole({ titre, texte, exemple, children }: { titre: string; texte: string; exemple?: boolean; children: ReactNode }) {
  const t = useTranslations("pay.PrfAbonnement");
  const message = useMessage();
  const router = useRouter();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(rejoindreEcole);
  const [ouvert, setOuvert] = useState(false);
  const [code, setCode] = useState("");
  const entre = donnees?.etat === "entre";
  useEffect(() => {
    if (entre) router.refresh();
  }, [entre, router]);
  return (
    <Carte>
      <Rang repartir="entre">
        <Pile ecart={4} className={css.texte}>
          <Titre niveau={3}>{titre}</Titre>
          <Texte taille={16}>{texte}</Texte>
        </Pile>
        {exemple ? (
          <BoutonLien variante="s" href={route("CptInvitation", { jeton: "exemple" })}>
            {t("ecoleBouton")}
          </BoutonLien>
        ) : (
          <Bouton variante="s" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
            {t("ecoleBouton")}
          </Bouton>
        )}
        {children}
      </Rang>
      {entre ? (
        <Note ton="reussite" annonce>
          {t("ecoleFaite")}
        </Note>
      ) : ouvert ? (
        <Formulaire onSubmit={soumettre(envoyer)} className={form.form}>
          <Champ etiquette={t("ecoleCode")} name="code" autoComplete="off" maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} erreur={donnees?.etat === "inconnu" || reponse?.etat === "invalide" ? t("ecoleInconnu") : undefined} />
          <Souci>{reponse?.etat === "invalide" ? null : message(reponse)}</Souci>
          <Rang>
            <Bouton type="submit" enCours={enCours}>
              {t("ecoleEnvoyer")}
            </Bouton>
          </Rang>
        </Formulaire>
      ) : null}
    </Carte>
  );
}
