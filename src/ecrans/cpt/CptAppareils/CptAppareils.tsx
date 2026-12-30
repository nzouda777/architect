import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { deconnecterAppareil, deconnecterAutres } from "@/server/actions/cpt";
import type { Raison } from "@/server/securite/journal";
import { Carte, CoqueEspace, EntetePage, Etiquette, Lien, Ligne, Note, Texte, Titre, TitreDetail, type Utilisateur } from "@/ui";
import { FormAction } from "../FormAction";
import css from "./CptAppareils.module.css";

const COMPTES = { enseignant: "PrfCompte", famille: "FamCompte", ecole: "EcoCompte" } as const;
export interface PropsAppareils {
  espace: keyof typeof COMPTES;
  utilisateur: Utilisateur;
  sessions: { id: string; nom: string; ici: boolean; vue: string }[];
  essais: { id: string; moment: string; detail: string; raison: Raison; reussi: boolean }[];
}

export function CptAppareils({ espace, utilisateur, sessions, essais }: PropsAppareils) {
  const t = useTranslations("cpt.CptAppareils");
  return (
    <CoqueEspace espace={espace} utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route(COMPTES[espace])}>{t("retour")}</Lien>} titre={t("titre")} sousTitre={t("sousTitre")} />
      <div className={css.colonnes}>
        <div className={css.gauche}>
          <Carte>
            <Titre niveau={2}>{t("connectes")}</Titre>
            <div>
              {sessions.map((s, i) => (
                <Ligne
                  key={s.id}
                  premiere={i === 0}
                  droite={
                    s.ici ? (
                      <Etiquette ton="reussite">{t("ici")}</Etiquette>
                    ) : (
                      <FormAction action={deconnecterAppareil} champs={{ session: s.id, espace }} variante="r">
                        {t("deconnecter")}
                      </FormAction>
                    )
                  }
                >
                  <TitreDetail titre={s.nom || t("inconnu")} detail={s.ici ? t("cetAppareil") : t("vu", { moment: s.vue })} />
                </Ligne>
              ))}
            </div>
            <FormAction action={deconnecterAutres} champs={{ espace }} variante="s" bloc>
              {t("deconnecterAutres")}
            </FormAction>
          </Carte>
        </div>
        <div className={css.droite}>
          <Carte>
            <Titre niveau={2}>{t("dernieres")}</Titre>
            {essais.length ? (
              <div>
                {essais.map((e, i) => (
                  <Ligne key={e.id} premiere={i === 0} droite={<Etiquette ton={e.reussi ? "reussite" : "attente"}>{t(`raisons.${e.raison}`)}</Etiquette>}>
                    <TitreDetail titre={e.moment} detail={e.detail} />
                  </Ligne>
                ))}
              </div>
            ) : (
              <Texte>{t("aucune")}</Texte>
            )}
            <Note icone="enveloppe">{t("note")}</Note>
          </Carte>
        </div>
      </div>
    </CoqueEspace>
  );
}
