"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { rejoindreClasse } from "@/server/actions/eleve";
import { Bouton, BoutonLien, Carte, Champ, CoqueEleve, Etiquette, Ligne, Note, PERSONNAGES, Portrait, Rang, Texte, Titre, TitreDetail, type Eleve } from "@/ui";
import commun from "../commun.module.css";
import { Entete } from "../Entete";
import css from "./ElvClasses.module.css";

export type Tache = { cle: string; titre: string; detail: string; genre: "defi" | "lecon" | "travail"; id: string; /** Un travail à reprendre passe devant. */ presse?: boolean };
export interface DonneesClasses {
  eleve: Eleve;
  /** Nombre de défis à faire. */
  defis: number;
  taches: Tache[];
  classes: { id: string; nom: string; detail: string; equipe?: string }[];
}
const LIENS = { defi: (id: string) => route("ElvDefi", { id }), lecon: (id: string) => route("ElvLecon", { id }), travail: (id: string) => route("ElvRendu", { id }) };

export function ElvClasses({ eleve, defis, taches, classes }: DonneesClasses) {
  const t = useTranslations("eleve.ElvClasses");
  return (
    <CoqueEleve actif="ElvClasses" eleve={eleve}>
      <Entete titre={t("titre")} />
      <div className={commun.colonnes}>
        <Carte className={css.taches}>
          <Rang repartir="entre">
            <h2 className={css.titre}>{t("aFaire")}</h2>
            {classes.length ? <Etiquette ton={defis ? "attente" : "reussite"}>{t("defis", { nombre: defis })}</Etiquette> : null}
          </Rang>
          {taches.length ? (
            <div>
              {taches.map((x, i) => (
                <Ligne
                  key={x.cle}
                  premiere={i === 0}
                  droite={
                    <BoutonLien variante={x.genre === "defi" || x.presse ? "y" : "s"} href={LIENS[x.genre](x.id)} aria-label={t("vers", { action: t(`actions.${x.genre}`), titre: x.titre })}>
                      {t(`actions.${x.genre}`)}
                    </BoutonLien>
                  }
                >
                  <TitreDetail titre={x.titre} detail={x.detail} />
                </Ligne>
              ))}
            </div>
          ) : (
            <Texte taille={18}>{t(classes.length ? "rien" : "rienSansClasse")}</Texte>
          )}
        </Carte>
        <div className={css.cote}>
          {classes.map((c) => (
            <Carte key={c.id}>
              <Titre niveau={2}>{c.nom}</Titre>
              <Texte taille={16}>{c.detail}</Texte>
              <div className={css.portraits}>
                <Portrait personnage={PERSONNAGES.ciel} />
                <Portrait personnage={PERSONNAGES.saumon} />
                <Portrait personnage={PERSONNAGES.menthe} />
              </div>
              {c.equipe ? (
                <BoutonLien variante="s" href={route("ElvEquipe", { id: c.equipe })}>
                  {t("equipe")}
                </BoutonLien>
              ) : null}
            </Carte>
          ))}
          <Entrer />
        </div>
      </div>
    </CoqueEleve>
  );
}

function Entrer() {
  const t = useTranslations("eleve.ElvClasses");
  const message = useMessage();
  const router = useRouter();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(rejoindreClasse);
  const [code, setCode] = useState("");
  const entre = donnees?.etat === "entre";
  useEffect(() => {
    if (entre) router.refresh();
  }, [entre, router]);
  return (
    <Carte>
      <Titre niveau={2}>{t("nouvelle")}</Titre>
      <form action={envoyer} className={commun.form}>
        <Champ
          etiquette={t("code")}
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          erreur={donnees?.etat === "inconnu" ? t("inconnu") : donnees?.etat === "attends" ? t("attends", { minutes: donnees.minutes }) : (message(reponse) ?? undefined)}
        />
        <Bouton type="submit" enCours={enCours}>
          {t("entrer")}
        </Bouton>
      </form>
      {entre ? (
        <Note ton="reussite" annonce>
          {t("bienvenue")}
        </Note>
      ) : null}
    </Carte>
  );
}
