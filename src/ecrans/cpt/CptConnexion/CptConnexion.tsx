"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { Aller, BoutonLien, CarteCentree, Champ, ChoixCartes, Rang, Texte, Titre } from "@/ui";

type Profil = "eleve" | "enseignant" | "parent" | "ecole";
const ESPACES = { enseignant: "PrfAccueil", parent: "FamAccueil", ecole: "EcoAccueil" } as const;
type Courriels = Record<keyof typeof ESPACES, string>;
const VIDES: Courriels = { enseignant: "", parent: "", ecole: "" };

/** Les boutons sont encore des liens, comme dans la maquette : l'agent « acces » y branche les vraies actions. */
export function CptConnexion({ profil: depart = "enseignant", courriels: remplis = VIDES }: { profil?: Profil; courriels?: Courriels }) {
  const t = useTranslations("cpt.CptConnexion");
  const [profil, setProfil] = useState<Profil>(depart);
  const [courriels, setCourriels] = useState(remplis);
  const options = (["eleve", "enseignant", "parent", "ecole"] as const).map((p) => ({ valeur: p, texte: t(`profils.${p}.nom`), detail: t(`profils.${p}.detail`) }));
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("titre")}</Titre>
      <ChoixCartes etiquette={t("profil")} options={options} valeur={profil} onChange={setProfil} />
      {profil === "eleve" ? (
        <BoutonLien variante="y" grand bloc href={route("CptEleve")}>
          {t("codeClasse")}
        </BoutonLien>
      ) : (
        <>
          <Champ
            key={profil}
            etiquette={t("courriel")}
            type="email"
            name="courriel"
            autoComplete="email"
            value={courriels[profil]}
            onChange={(e) => setCourriels({ ...courriels, [profil]: e.target.value })}
          />
          <BoutonLien variante="y" grand bloc href={route("CptLien")}>
            {t("recevoirLien")}
          </BoutonLien>
          <Rang>
            <BoutonLien variante="s" href={route(ESPACES[profil])}>
              {t("google")}
            </BoutonLien>
            <BoutonLien variante="s" href={route(ESPACES[profil])}>
              {t("microsoft")}
            </BoutonLien>
          </Rang>
          <Texte taille={16} gris>
            {t("sansMotDePasse")}
          </Texte>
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
