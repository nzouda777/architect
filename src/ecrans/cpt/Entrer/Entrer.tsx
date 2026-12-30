"use client";

import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { entrerParLien, presenterLien } from "@/server/actions/cpt";
import type { Reponse } from "@/server/acces/cadre";
import { Bouton, CarteCentree, Lien, Note, Rang, RondIcone, Texte, Titre } from "@/ui";
import css from "../commun.module.css";
import { Souci } from "../Commun";
import { CptExpire } from "../CptExpire/CptExpire";
import { OuvrirJeton } from "../OuvrirJeton";
import { useEnvoi, useMessage } from "../useEnvoi";

/** Écran sans maquette : un lien ouvert sur un autre appareil que celui de la demande. Composants de CptLien. */
export function Entrer() {
  return <OuvrirJeton action={presenterLien} sansJeton={<CptExpire />} rendu={(r, jeton) => <Confirmer reponse={r} jeton={jeton} />} />;
}

export function Confirmer({ reponse, jeton }: { reponse: Reponse<unknown>; jeton: string }) {
  const t = useTranslations("cpt.Entrer");
  const message = useMessage();
  const { envoyer, enCours, reponse: suite } = useEnvoi(entrerParLien);
  const d = reponse.etat === "ok" ? reponse.donnees : null;
  const courriel = d && typeof d === "object" && "courriel" in d ? String(d.courriel) : null;
  if (!courriel) {
    return (
      <CarteCentree>
        <Souci>{message(reponse)}</Souci>
        <Lien href={route("CptConnexion")}>{t("pasMoi")}</Lien>
      </CarteCentree>
    );
  }
  return (
    <CarteCentree>
      <Rang>
        <RondIcone icone="enveloppe" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t.rich("texte", { adresse: courriel, courriel: (mots) => <strong>{mots}</strong> })}</Texte>
      <form action={envoyer} className={css.form}>
        <input type="hidden" name="jeton" value={jeton} />
        <Bouton type="submit" variante="y" grand bloc enCours={enCours}>
          {t("entrer")}
        </Bouton>
      </form>
      <Souci>{message(suite)}</Souci>
      <Rang>
        <Lien href={route("CptConnexion")}>{t("pasMoi")}</Lien>
      </Rang>
      <Note icone="question">{t("note")}</Note>
    </CarteCentree>
  );
}
