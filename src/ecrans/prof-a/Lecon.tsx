"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { lirePreparation, oublierPreparation, type Preparation } from "@/ecrans/site/preparation";
import { route } from "@/routes";
import { Bouton, BoutonLien, Carte, Note, Rang, Texte, Titre, ZoneTexte } from "@/ui";

const ecouteurs = new Set<() => void>();
const ecouter = (f: () => void) => {
  ecouteurs.add(f);
  return () => void ecouteurs.delete(f);
};
// Un texte se compare par sa valeur : aucune copie en mémoire à tenir à jour.
const lire = () => JSON.stringify(lirePreparation());

/** Ce que la personne a préparé avant d'avoir un compte. `null` : rien, ou pas encore lu. */
export const usePreparation = (): Preparation | null => JSON.parse(useSyncExternalStore(ecouter, lire, () => "null")) as Preparation | null;

/**
 * La leçon écrite avant l'inscription. Elle n'est oubliée que sur demande : l'effacer dès la lecture la perdrait au premier rechargement.
 * « Créer des jeux » ouvre le dépôt de cours, déjà rempli : la personne la relit, puis l'envoie. Rien ne part sans ce geste.
 */
export function Lecon() {
  const t = useTranslations("prof-a.Lecon");
  const p = usePreparation();
  const [copie, setCopie] = useState<"copiee" | "aLaMain" | null>(null);
  const [demande, setDemande] = useState(false);
  if (!p?.lecon.trim()) return null;
  const copier = () => {
    const fini = navigator.clipboard ? navigator.clipboard.writeText(p.lecon) : Promise.reject(new Error());
    fini.then(() => setCopie("copiee")).catch(() => setCopie("aLaMain"));
  };
  const retirer = () => {
    oublierPreparation();
    ecouteurs.forEach((f) => f());
  };
  return (
    <Carte>
      <Titre niveau={2}>{t("titre")}</Titre>
      <Texte taille={16}>{t("detail")}</Texte>
      <ZoneTexte etiquette={t("etiquette")} hauteur={150} readOnly value={p.lecon} />
      <div aria-live="polite">{copie ? <Note icone={copie === "copiee" ? "coche" : "question"}>{t(copie)}</Note> : null}</div>
      {demande ? (
        <>
          <Texte taille={16}>{t("question")}</Texte>
          <Rang>
            <Bouton variante="s" onClick={retirer}>
              {t("confirmer")}
            </Bouton>
            <Bouton variante="s" onClick={() => setDemande(false)}>
              {t("garder")}
            </Bouton>
          </Rang>
        </>
      ) : (
        <Rang>
          <BoutonLien variante="p" href={route("CoursIAAjout")}>
            {t("jeux")}
          </BoutonLien>
          <Bouton variante="y" onClick={copier}>
            {t("copier")}
          </Bouton>
          <Bouton variante="s" onClick={() => setDemande(true)}>
            {t("retirer")}
          </Bouton>
        </Rang>
      )}
    </Carte>
  );
}
