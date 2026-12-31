"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { useMessage } from "@/ecrans/cpt/useEnvoi";
import { noterVirement } from "@/server/actions/pay-equipe";
import { Bouton, Carte, Champ, Formulaire, Rang, Texte, Titre } from "@/ui";
import css from "./AdmPaiement.module.css";
import { CodeRecent } from "./CodeRecent";

/** Un virement reçu à la banque, en deux temps : la référence, puis la confirmation. La licence s'ouvre aussitôt. */
export function Virement({ id, client, total }: { id: string; client: string; total: string }) {
  const t = useTranslations("admin.AdmPaiement");
  const message = useMessage();
  const router = useRouter();
  const [reference, setReference] = useState("");
  const [faux, setFaux] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const [reponse, setReponse] = useState<Awaited<ReturnType<typeof noterVirement>> | null>(null);
  const [enCours, demarrer] = useTransition();
  const oui = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirme) oui.current?.querySelector("button")?.focus();
  }, [confirme]);
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const manque = reference.trim().length < 3;
    setFaux(manque);
    if (manque || !confirme) return setConfirme(!manque);
    demarrer(async () => {
      const r = await noterVirement({ paiement: id, reference });
      setReponse(r);
      setConfirme(false);
      if (r.etat === "ok") router.refresh();
    });
  };
  const d = reponse?.etat === "ok" ? reponse.donnees : null;
  return (
    <Carte>
      <Titre niveau={2}>{t("virement.titre")}</Titre>
      <Texte taille={16}>{t("virement.texte", { total })}</Texte>
      <Formulaire onSubmit={soumettre} noValidate className={css.form}>
        <Champ
          etiquette={t("virement.reference")}
          name="reference"
          autoComplete="off"
          maxLength={120}
          required
          value={reference}
          erreur={faux ? t("virement.referenceFausse") : undefined}
          onChange={(e) => {
            setReference(e.target.value);
            setConfirme(false);
          }}
        />
        {reponse?.etat === "confirmation" ? <CodeRecent id={id} /> : null}
        <Souci>{d && d.etat !== "recu" ? t(`virement.${d.etat}`) : reponse?.etat === "confirmation" ? null : message(reponse)}</Souci>
        {confirme ? (
          <div ref={oui} className={css.confirmer}>
            <Titre niveau={3}>{t("virement.confirmerTitre", { total, nom: client })}</Titre>
            <Rang>
              <Bouton type="submit" enCours={enCours}>
                {t("virement.confirmer")}
              </Bouton>
              <Bouton variante="s" disabled={enCours} onClick={() => setConfirme(false)}>
                {t("annuler")}
              </Bouton>
            </Rang>
          </div>
        ) : (
          <Bouton type="submit" grand bloc>
            {t("virement.recu")}
          </Bouton>
        )}
      </Formulaire>
    </Carte>
  );
}
