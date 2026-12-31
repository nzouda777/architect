"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { demanderConnexion, entrerParFournisseur } from "@/server/actions/cpt";
import { Aller, Bouton, BoutonLien, CarteCentree, Champ, ChoixCartes, Note, Rang, Texte, Titre } from "@/ui";
import css from "../commun.module.css";
import { Piege, Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";

export type Profil = "eleve" | "enseignant" | "parent" | "ecole";
const ESPACES = { enseignant: "enseignant", parent: "famille", ecole: "ecole" } as const;
type Courriels = Record<keyof typeof ESPACES, string>;
const VIDES: Courriels = { enseignant: "", parent: "", ecole: "" };
export type RefusFournisseur = "refus" | "deja_un_compte" | "non_verifie" | "adresse" | "ferme" | "panne";

export function CptConnexion({
  profil: depart = "enseignant",
  courriels: remplis = VIDES,
  suite,
  refus,
  google = true,
  microsoft = true,
  entretien,
  lienOuvert = true,
}: {
  profil?: Profil;
  courriels?: Courriels;
  /** Page demandée avant la connexion. Contrôlée par le serveur. */
  suite?: string;
  refus?: RefusFournisseur;
  /** Cachés tant que leurs clés manquent. */
  google?: boolean;
  microsoft?: boolean;
  /** Le service est en pause : seule l'équipe entre. */
  entretien?: boolean;
  /** Faux tant que l'envoi de courriels n'est pas réglé. */
  lienOuvert?: boolean;
}) {
  const t = useTranslations("cpt.CptConnexion");
  const message = useMessage();
  const [profil, setProfil] = useState<Profil>(depart);
  const [courriels, setCourriels] = useState(remplis);
  const lien = useEnvoi(demanderConnexion);
  const externe = useEnvoi(entrerParFournisseur);
  const options = (["eleve", "enseignant", "parent", "ecole"] as const).map((p) => ({ valeur: p, texte: t(`profils.${p}.nom`), detail: t(`profils.${p}.detail`) }));
  const souci = message(lien.reponse) ?? undefined;
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("titre")}</Titre>
      {entretien ? <Note icone="engrenage">{t("entretien")}</Note> : !lienOuvert && profil !== "eleve" ? <Note icone="engrenage">{t("lienFerme")}</Note> : null}
      <ChoixCartes etiquette={t("profil")} options={options} valeur={profil} onChange={setProfil} />
      {refus ? <Souci>{t(`suiteGoogle.${refus}`)}</Souci> : null}
      {profil === "eleve" ? (
        <BoutonLien variante="y" grand bloc href={route("CptEleve")}>
          {t("codeClasse")}
        </BoutonLien>
      ) : (
        <>
          {lienOuvert ? <form action={lien.envoyer} className={css.form} noValidate>
            <input type="hidden" name="espace" value={ESPACES[profil]} />
            {suite ? <input type="hidden" name="suite" value={suite} /> : null}
            <Piege />
            <Champ
              key={profil}
              etiquette={t("courriel")}
              type="email"
              name="courriel"
              autoComplete="email"
              required
              erreur={souci}
              value={courriels[profil]}
              onChange={(e) => setCourriels({ ...courriels, [profil]: e.target.value })}
            />
            <Bouton type="submit" variante="y" grand bloc enCours={lien.enCours}>
              {t("recevoirLien")}
            </Bouton>
          </form> : null}
          {google || microsoft ? (
            <form action={externe.envoyer} className={css.form}>
              <input type="hidden" name="espace" value={ESPACES[profil]} />
              {suite ? <input type="hidden" name="suite" value={suite} /> : null}
              <Rang>
                {google ? (
                  <Bouton type="submit" name="fournisseur" value="google" variante="s" disabled={externe.enCours}>
                    {t("google")}
                  </Bouton>
                ) : null}
                {microsoft ? (
                  <Bouton type="submit" name="fournisseur" value="microsoft" variante="s" disabled={externe.enCours}>
                    {t("microsoft")}
                  </Bouton>
                ) : null}
              </Rang>
              <Souci>{message(externe.reponse)}</Souci>
            </form>
          ) : null}
          {lienOuvert ? (
            <Texte taille={16} gris>
              {t("sansMotDePasse")}
            </Texte>
          ) : null}
        </>
      )}
      <Texte>
        {t.rich("pasDeCompte", {
          enseignant: (mots) => <Aller href={route("Inscription")}>{mots}</Aller>,
          parent: (mots) => <Aller href={route("CptParent")}>{mots}</Aller>,
        })}
      </Texte>
    </CarteCentree>
  );
}
