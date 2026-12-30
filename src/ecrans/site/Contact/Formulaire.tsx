"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Piege, Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { cheminEssais } from "../SitJeux/jeux";
import { ecrireContact } from "@/server/actions/site";
import { Aller, ChoixSegmente, cx } from "@/ui";
import vitrine from "../Vitrine.module.css";
import css from "./Contact.module.css";

const ROLES = ["enseignant", "direction", "parent"] as const;
type Role = (typeof ROLES)[number];

function ChampLibre({ etiquette, erreur, children }: { etiquette: ReactNode; erreur?: string; children: (p: { className: string | undefined; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label className={vitrine.champ}>
        {etiquette}
        {children({ className: vitrine.saisie, ...(erreur ? { "aria-invalid": true, "aria-describedby": id } : {}) })}
      </label>
      {erreur ? (
        <p id={id} role="alert" className={vitrine.erreur}>
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
export const ChampVitrine = ({ etiquette, erreur, ...reste }: InputHTMLAttributes<HTMLInputElement> & { etiquette: ReactNode; erreur?: string }) => (
  <ChampLibre etiquette={etiquette} erreur={erreur}>
    {(p) => <input {...reste} {...p} />}
  </ChampLibre>
);
export const TexteVitrine = ({ etiquette, erreur, className, ...reste }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { etiquette: ReactNode; erreur?: string }) => (
  <ChampLibre etiquette={etiquette} erreur={erreur}>
    {(p) => <textarea {...reste} {...p} className={cx(p.className, className)} />}
  </ChampLibre>
);

export function Formulaire() {
  const t = useTranslations("site.Contact");
  const message = useMessage();
  const { reponse, envoyer, enCours, donnees } = useEnvoi(ecrireContact);
  // Les champs restent à la personne : une erreur ne lui fait rien retaper.
  const [role, setRole] = useState<Role>("enseignant");
  const [saisie, setSaisie] = useState({ nom: "", courriel: "", message: "" });
  const ecrire = (champ: keyof typeof saisie) => (e: { target: { value: string } }) => setSaisie((s) => ({ ...s, [champ]: e.target.value }));
  const merci = useRef<HTMLHeadingElement>(null);
  const recu = donnees?.etat === "recu";
  useEffect(() => {
    if (recu) merci.current?.focus();
  }, [recu]);

  if (recu) {
    return (
      <div className={css.merci}>
        <h2 ref={merci} tabIndex={-1}>
          {t("merci")}
        </h2>
        <p>{t("attendre")}</p>
        <Aller className={vitrine.appel} href={cheminEssais}>
          {t("jeux")}
        </Aller>
      </div>
    );
  }
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const refus = donnees?.etat === "courriel" ? t(`erreurs.${donnees.raison}`) : undefined;
  return (
    <form action={envoyer} noValidate className={css.formulaire}>
      <input type="hidden" name="role" value={role} />
      <Piege />
      <ChoixSegmente etiquette={t("vousEtes")} options={ROLES.map((r) => ({ valeur: r, texte: t(`roles.${r}.nom`) }))} valeur={role} onChange={setRole} className={css.roles} />
      <ChampVitrine etiquette={t("nom")} type="text" name="nom" autoComplete="name" maxLength={120} required value={saisie.nom} onChange={ecrire("nom")} erreur={champs.nom ? t("erreurs.nom") : undefined} />
      <ChampVitrine etiquette={t("courriel")} type="email" name="courriel" autoComplete="email" required value={saisie.courriel} onChange={ecrire("courriel")} erreur={champs.courriel ? t("erreurs.courriel") : refus} />
      <TexteVitrine etiquette={t(`roles.${role}.question`)} name="message" maxLength={4000} required value={saisie.message} onChange={ecrire("message")} erreur={champs.message ? t("erreurs.message") : undefined} className={css.message} />
      <button type="submit" className={vitrine.appel} disabled={enCours} aria-busy={enCours || undefined}>
        {enCours ? t("envoi") : t("envoyer")}
      </button>
      {reponse?.etat === "invalide" ? null : <Souci>{message(reponse)}</Souci>}
      <p className={css.promesse}>{t("promesse")}</p>
    </form>
  );
}
