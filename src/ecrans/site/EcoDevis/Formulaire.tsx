"use client";

import { useTranslations } from "next-intl";
import { startTransition, useState, type FormEvent } from "react";
import { Piege, Souci } from "@/ecrans/cpt/Commun";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { demanderSoumission } from "@/server/actions/site";
import { Bouton, Carte, Case, Champ, Colonnes, Formulaire as Envoi, Ligne, Liste, Rang, Texte, Titre, TitreDetail } from "@/ui";
import { calculerLicence, ecrireCents, ELEVES_MAX, nomTaxes, PROVINCES_NOMS, type Province } from "../licence";
import css from "./EcoDevis.module.css";

export interface DepartDevis {
  ecole: string;
  province: Province;
  nom: string;
  courriel: string;
  eleves: string;
  demo: boolean;
}

const lireNombre = (v: string): number | null => {
  const n = /^\d{1,6}$/.test(v.replace(/\s/g, "")) ? Number(v.replace(/\s/g, "")) : 0;
  return n >= 1 && n <= ELEVES_MAX ? n : null;
};

/** `pdf` : la soumission part en PDF. Faux tant que l'envoi de pièces jointes n'existe pas : la page ne promet que ce qui part. */
export function Formulaire({ depart, provinces, pdf }: { depart: DepartDevis; provinces: readonly Province[]; pdf?: boolean }) {
  const t = useTranslations("site.EcoDevis");
  const message = useMessage();
  const { reponse, envoyer, enCours, donnees } = useEnvoi(demanderSoumission);
  const [s, setS] = useState(depart);
  const ecrire = (champ: "ecole" | "nom" | "courriel" | "eleves") => (e: { target: { value: string } }) => setS((x) => ({ ...x, [champ]: e.target.value }));
  const champs = reponse?.etat === "invalide" ? reponse.champs : {};
  const refus = donnees?.etat === "courriel" ? t(`erreurs.${donnees.raison}`) : undefined;
  const nombre = lireNombre(s.eleves);
  const prix = nombre === null ? null : calculerLicence(nombre, s.province);
  // `action` viderait le formulaire après la réponse, et la liste reviendrait au Québec sans le dire.
  const soumettre = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    startTransition(() => envoyer(donnees));
  };
  const montant = (cents: number | undefined) => (cents === undefined ? "–" : ecrireCents(cents));
  return (
    <Colonnes
      large={
        <Carte fond="gris" marge={28}>
          <Envoi onSubmit={soumettre} noValidate className={css.formulaire}>
            <Piege />
            <Rang aligner="bas" className={css.rang}>
              <Champ etiquette={t("ecole")} className={css.large} name="ecole" autoComplete="organization" maxLength={120} required value={s.ecole} onChange={ecrire("ecole")} erreur={champs.ecole ? t("erreurs.ecole") : undefined} />
              <Liste etiquette={t("province")} className={css.moyen} name="province" value={s.province} onChange={(e) => setS((x) => ({ ...x, province: e.target.value as Province }))}>
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {PROVINCES_NOMS[p]}
                  </option>
                ))}
              </Liste>
            </Rang>
            <Rang aligner="bas" className={css.rang}>
              <Champ etiquette={t("nom")} className={css.large} name="nom" autoComplete="name" maxLength={120} required value={s.nom} onChange={ecrire("nom")} erreur={champs.nom ? t("erreurs.nom") : undefined} />
              <Champ etiquette={t("courriel")} className={css.large} type="email" name="courriel" autoComplete="email" required value={s.courriel} onChange={ecrire("courriel")} erreur={champs.courriel ? t("erreurs.courriel") : refus} />
            </Rang>
            <Champ etiquette={t("eleves")} name="eleves" inputMode="numeric" maxLength={7} required value={s.eleves} onChange={ecrire("eleves")} erreur={champs.eleves ? t("erreurs.eleves") : undefined} />
            <Case nom="demo" actif={s.demo} onChange={(demo) => setS((x) => ({ ...x, demo }))}>
              {t("demonstration")}
            </Case>
            <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
              {t("envoyer")}
            </Bouton>
            {reponse?.etat === "invalide" ? null : <Souci>{message(reponse)}</Souci>}
          </Envoi>
        </Carte>
      }
      etroite={
        <Carte fond="nuit">
          <Titre niveau={2}>{t("estimation")}</Titre>
          <div aria-live="polite">
            <Ligne premiere droite={montant(prix?.sousTotal)}>
              {t("ligne", { nombre: nombre === null ? "–" : String(nombre) })}
            </Ligne>
            <Ligne className={css.trait} droite={montant(prix?.taxes)}>
              {t(`taxes.${nomTaxes(s.province)}`)}
            </Ligne>
            <Ligne className={css.trait} droite={<strong className={css.total}>{montant(prix?.total)}</strong>}>
              <TitreDetail titre={t("total")} />
            </Ligne>
          </div>
          <Texte taille={16}>{t(pdf ? "pdf" : "sansPdf")}</Texte>
        </Carte>
      }
    />
  );
}
