"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { route } from "@/routes";
import { Bouton, BoutonLien, CarteCentree, Lien, Note, Rang, RondIcone, Texte, Titre } from "@/ui";

/** Durée réelle, qui descend toute seule. À zéro, le bouton s'ouvre. */
export function CptBloque({ secondes, retour = route("CptConnexion") }: { secondes: number; retour?: string }) {
  const t = useTranslations("cpt.CptBloque");
  const [reste, setReste] = useState(secondes);
  useEffect(() => {
    const fin = performance.now() + secondes * 1000;
    const minuterie = setInterval(() => setReste(Math.max(0, Math.ceil((fin - performance.now()) / 1000))), 1000);
    return () => clearInterval(minuterie);
  }, [secondes]);
  const minutes = Math.ceil(reste / 60);
  const duree = minutes > 90 ? t("heures", { n: Math.ceil(minutes / 60) }) : t("minutes", { n: minutes });
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="cadenas" ton="attente" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <div role="status">
        <Texte taille={18}>{reste > 0 ? t.rich("texte", { duree, fort: (mots) => <strong>{mots}</strong> }) : t("fini")}</Texte>
      </div>
      <Note icone="bouclier">{t("note")}</Note>
      {reste > 0 ? (
        <Bouton variante="s" grand bloc aria-disabled="true">
          {t("reessayerDans", { duree })}
        </Bouton>
      ) : (
        <BoutonLien variante="s" grand bloc href={retour}>
          {t("reessayer")}
        </BoutonLien>
      )}
      <Lien href={route("SitAide")}>{t("aide")}</Lien>
    </CarteCentree>
  );
}
