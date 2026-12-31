import { useTranslations } from "next-intl";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { route } from "@/routes";
import { reprendreAbonnement } from "@/server/actions/pay";
import { BoutonLien, Carte, EntetePage, Etiquette, Grille, Lien, Note, Pile, Rang, Tableau, Texte, Titre } from "@/ui";
import { CoqueAbo, type CadreFamille } from "../Coque";
import type { Offre, Rythme } from "../prix";
import css from "./AboGestion.module.css";

export type Recu = { numero: string; date: string; montant: string; etat: "payee" | "remboursee" | "echec" };
export type AbonnementVu = {
  offre: Offre;
  rythme: Rythme;
  /** Montant déjà mis en forme par le serveur, à partir des cents. */
  montant: string;
  prochainPaiement: string;
  etat: { genre: "actif" } | { genre: "arret" | "echec"; jusquAu: string };
};
export type VueAbonnement = {
  /** Offert par Architect jusqu'à cette date. Nul si un abonnement payé passe avant. */
  offert?: string | null;
  /** Le site n'a pas encore de paiement : aucun bouton ne peut marcher. */
  bientot?: boolean;
  abonnement: AbonnementVu | null; carte: { fin: string; expiration: string } | null; recus: Recu[];
};
export const TON_RECU = { payee: "reussite", remboursee: "neutre", echec: "alerte" } as const;

export function AboGestion({ cadre, enfants, vue, carteChangee }: { cadre: CadreFamille; enfants: { prenom: string; nombre: number }; vue: VueAbonnement; carteChangee?: boolean }) {
  const t = useTranslations("pay.AboGestion");
  const { abonnement: a, carte, recus, offert, bientot } = vue;
  const etat = a?.etat.genre ?? (offert ? "offert" : "aucun");
  const offre = t(`offres.${a?.offre ?? "famille"}`);
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage titre={etat === "actif" ? t("titre") : t(`titres.${etat}`)} sousTitre={!a ? (offert ? t("sousTitres.offert") : t("sousTitres.aucun")) : a.etat.genre === "arret" ? t("sousTitres.arret", { offre, date: a.etat.jusquAu }) : t("sousTitre", { offre, rythme: a.rythme })} />
      {carteChangee ? (
        <Note ton="reussite" annonce>
          {t("carteChangee")}
        </Note>
      ) : null}
      {a?.etat.genre === "echec" ? (
        <Note ton="alerte" annonce>
          {t("echec", { date: a.etat.jusquAu })} {bientot ? null : <Lien href={route("AboEchec")}>{t("regler")}</Lien>}
        </Note>
      ) : null}
      {bientot && !offert ? <Note ton="attente">{t(a ? "bientotAbonne" : "bientot")}</Note> : null}
      {a ? (
        <Grille min={300}>
          <Carte>
            <Titre niveau={2}>{t("prochain")}</Titre>
            {a.etat.genre === "arret" ? (
              <>
                <strong className={css.montant}>{t("aucunPaiement")}</strong>
                <Texte taille={16}>{t("arretPrevu", { date: a.etat.jusquAu })}</Texte>
                {bientot ? null : (
                  <FormAction action={reprendreAbonnement} champs={{ offre: a.offre }}>
                    {t("reprendre")}
                  </FormAction>
                )}
              </>
            ) : (
              <>
                <strong className={css.montant}>{a.montant}</strong>
                <Texte taille={16}>{t("date", { date: a.prochainPaiement })}</Texte>
                {bientot ? null : (
                  <BoutonLien variante="s" href={route("AboChanger")}>
                    {t("changerOffre")}
                  </BoutonLien>
                )}
              </>
            )}
          </Carte>
          <Carte>
            <Titre niveau={2}>{t("moyen")}</Titre>
            {carte ? (
              <Rang>
                <span className={css.carte}>{t("carte")}</span>
                <Pile ecart={0}>
                  <p className={css.numero}>{t("finitPar", { fin: carte.fin })}</p>
                  <Texte taille={15} gris>
                    {t("expire", { date: carte.expiration })}
                  </Texte>
                </Pile>
              </Rang>
            ) : (
              <Texte>{t("sansCarte")}</Texte>
            )}
            {bientot ? null : (
              <BoutonLien variante="s" href={route(a.etat.genre === "echec" ? "AboEchec" : "AboCarte")}>
                {t("changerCarte")}
              </BoutonLien>
            )}
          </Carte>
        </Grille>
      ) : offert ? (
        <Carte>
          <Titre niveau={2}>{offre}</Titre>
          <Texte taille={16}>{t("offert", { date: offert })}</Texte>
        </Carte>
      ) : (
        <Carte>
          <Rang repartir="entre">
            <Pile ecart={4} className={css.arret}>
              <Titre niveau={2}>{offre}</Titre>
              <Texte taille={16}>{t("offreTexte")}</Texte>
            </Pile>
            <BoutonLien href={route("AboOffre")}>{t("voirOffre")}</BoutonLien>
          </Rang>
        </Carte>
      )}
      {a || recus.length ? (
        <Carte>
          <Rang repartir="entre">
            <Titre niveau={2}>{t("recus")}</Titre>
            <Lien href={route("AboRembourse")}>{t("remboursement")}</Lien>
          </Rang>
          {recus.length ? (
            <Tableau legende={t("recus")} entetes={[t("colonnes.date"), t("colonnes.offre"), t("colonnes.montant"), t("colonnes.statut"), ""]}>
              {recus.map((r) => (
                <tr key={r.numero}>
                  <th scope="row">{r.date}</th>
                  <td>{offre}</td>
                  <td>{r.montant}</td>
                  <td>
                    <Etiquette ton={TON_RECU[r.etat]}>{t(`statuts.${r.etat}`)}</Etiquette>
                  </td>
                  <td>{r.etat === "echec" ? null : <Lien href={route("AboRecu", { numero: r.numero })}>{t("voirRecu")}</Lien>}</td>
                </tr>
              ))}
            </Tableau>
          ) : (
            <Texte>{t("aucunRecu")}</Texte>
          )}
        </Carte>
      ) : null}
      {a && a.etat.genre !== "arret" && !bientot ? (
        <Carte>
          <Rang repartir="entre">
            <Pile ecart={4} className={css.arret}>
              <Titre niveau={3}>{t("arreterTitre")}</Titre>
              <Texte taille={16}>{t("arreterTexte", enfants)}</Texte>
            </Pile>
            <BoutonLien variante="r" href={route("AboAnnuler")}>
              {t("arreter")}
            </BoutonLien>
          </Rang>
        </Carte>
      ) : null}
    </CoqueAbo>
  );
}
