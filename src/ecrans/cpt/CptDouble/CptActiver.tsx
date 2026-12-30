"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { encode } from "uqr";
import { preparerDouble } from "@/server/actions/cpt";
import { Bouton, CarteCentree, Case, Rang, RondIcone, Texte, Titre } from "@/ui";
import commun from "../commun.module.css";
import { Souci } from "../Commun";
import { useEnvoi, useMessage } from "../useEnvoi";
import { CptDouble } from "./CptDouble";
import css from "./CptDouble.module.css";

/** Écran sans maquette : première connexion d'un membre de l'équipe. Le secret et les codes ne s'affichent qu'une fois. */
export function CptActiver({ suite: retour }: { suite?: string }) {
  const t = useTranslations("cpt.CptActiver");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(preparerDouble);
  const [gardes, setGardes] = useState(false);
  const [suite, setSuite] = useState(false);
  if (suite || (donnees && !("codes" in donnees))) return <CptDouble suite={retour} />;
  return (
    <CarteCentree largeur={640}>
      <Rang>
        <RondIcone icone="bouclier" />
      </Rang>
      <Titre>{t("titre")}</Titre>
      <Texte taille={18}>{t("texte")}</Texte>
      {donnees && "codes" in donnees ? (
        <>
          <Texte taille={18}>{t("etape1")}</Texte>
          <div className={css.dessin}>
            <Dessin texte={donnees.adresse} etiquette={t("image")} />
          </div>
          <Texte taille={16}>{t.rich("cle", { secret: donnees.secret, cle: (mots) => <span className={css.cle}>{mots}</span> })}</Texte>
          <Texte taille={18}>{t("etape2")}</Texte>
          <ul className={css.codes}>
            {donnees.codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Case actif={gardes} onChange={setGardes}>
            {t("copies")}
          </Case>
          <Bouton grand bloc disabled={!gardes} onClick={() => setSuite(true)}>
            {t("suite")}
          </Bouton>
        </>
      ) : (
        <form action={envoyer} className={commun.form}>
          <Bouton type="submit" grand bloc enCours={enCours}>
            {t("commencer")}
          </Bouton>
          <Souci>{message(reponse)}</Souci>
        </form>
      )}
    </CarteCentree>
  );
}

/** Code à lire avec l'appareil photo, dessiné ici : le secret ne passe par aucun service. */
function Dessin({ texte, etiquette }: { texte: string; etiquette: string }) {
  const { data, size } = encode(texte, { border: 2 });
  const trace = data.flatMap((ligne, y) => ligne.map((plein, x) => (plein ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg role="img" aria-label={etiquette} width="220" height="220" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#FFFFFF" />
      <path d={trace} fill="#141B3D" />
    </svg>
  );
}
