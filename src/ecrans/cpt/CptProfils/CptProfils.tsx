"use client";

import { useTranslations } from "next-intl";
import { choisir } from "@/server/actions/cpt";
import { route } from "@/routes";
import { Aller, CarteCentree, Portrait, RondIcone, Titre, type Personnage } from "@/ui";
import { cx } from "@/ui/cx";
import commun from "../commun.module.css";
import { personnageDe } from "../personnages";
import { useEnvoi } from "../useEnvoi";
import css from "./CptProfils.module.css";

const FONDS = [css.jaune, css.bleu, css.vert, css.rose];
export interface EnfantProfil {
  id: string;
  prenom: string;
  annee: number;
  personnage?: Personnage;
}

export function CptProfils({ enfants }: { enfants: EnfantProfil[] }) {
  const t = useTranslations("cpt.CptProfils");
  const { envoyer, enCours } = useEnvoi(choisir);
  return (
    <CarteCentree largeur={640}>
      <Titre>{t("titre")}</Titre>
      <form action={envoyer} className={commun.form}>
        <div className={css.profils}>
          {enfants.map((e, i) => (
            <button key={e.id} type="submit" name="eleve" value={e.id} className={cx(css.profil, FONDS[i % FONDS.length])} disabled={enCours} aria-busy={enCours || undefined}>
              <Portrait taille={86} personnage={e.personnage ?? personnageDe(e.id)} />
              {e.prenom}
              <span className={css.detail}>{t("annee", { annee: e.annee })}</span>
            </button>
          ))}
          <Aller href={route("CptConnexion")} className={css.profil}>
            <RondIcone icone="personne" ton="cielBleu" taille={86} />
            {t("parent")}
            <span className={css.detail}>{t("avecCourriel")}</span>
          </Aller>
        </div>
      </form>
    </CarteCentree>
  );
}
