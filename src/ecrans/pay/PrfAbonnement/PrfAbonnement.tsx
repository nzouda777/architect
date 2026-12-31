import { useTranslations } from "next-intl";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { route } from "@/routes";
import { reprendreAbonnement } from "@/server/actions/pay";
import { Barre, BoutonLien, Carte, EntetePage, Etiquette, Grille, Lien, Note, Rang, Tableau, Texte, Titre } from "@/ui";
import { TON_RECU, type VueAbonnement } from "../AboGestion/AboGestion";
import { CoqueAbo, type CadreProf } from "../Coque";
import { CodeEcole } from "./CodeEcole";
import css from "./PrfAbonnement.module.css";

export interface Usage {
  faits: number;
  max: number;
  /** « de décembre », « d'avril ». */
  deMois: string;
  repart: string;
}

export function PrfAbonnement({ cadre, vue, usage, ecole, carteChangee, exemple }: { cadre: CadreProf; vue: VueAbonnement; usage: Usage; /** L'école paie déjà l'offre complète. */ ecole?: boolean; carteChangee?: boolean; exemple?: boolean }) {
  const t = useTranslations("pay.PrfAbonnement");
  const g = useTranslations("pay.AboGestion");
  const { abonnement: a, recus, carte, offert, bientot } = vue;
  const genre = a?.etat.genre ?? (ecole ? "ecole" : offert ? "offert" : "aucun");
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={<Lien href={route("PrfCompte")}>{t("retour")}</Lien>} titre={genre === "actif" ? t("titre") : t(`titres.${genre}`)} />
      {a?.etat.genre === "echec" ? (
        <Note ton="alerte" annonce>
          {g("echec", { date: a.etat.jusquAu })} {bientot ? null : <Lien href={route("PrfCarte")}>{t("regler")}</Lien>}
        </Note>
      ) : null}
      {carteChangee ? (
        <Note ton="reussite" annonce>
          {g("carteChangee")}
        </Note>
      ) : null}
      {bientot && a ? <Note ton="attente">{g("bientotAbonne")}</Note> : null}
      <Grille min={300}>
        <Carte>
          {!a ? (
            <>
              <Titre niveau={2}>{t("proTitre")}</Titre>
              <Texte taille={16}>{t("proTexte")}</Texte>
              {ecole ? (
                <Texte taille={16}>{t("sansAchat")}</Texte>
              ) : offert ? (
                <Texte taille={16}>{g("offert", { date: offert })}</Texte>
              ) : bientot ? (
                <Texte taille={16}>{g("bientot")}</Texte>
              ) : (
                <BoutonLien href={route("ProPaiement")}>{t("voirPro")}</BoutonLien>
              )}
            </>
          ) : a.etat.genre === "arret" ? (
            <>
              <Titre niveau={2}>{t("prochain")}</Titre>
              <strong className={css.montant}>{g("aucunPaiement")}</strong>
              <Texte taille={16}>{g("arretPrevu", { date: a.etat.jusquAu })}</Texte>
              {bientot ? null : (
                <FormAction action={reprendreAbonnement} champs={{ offre: "pro" }}>
                  {g("reprendre")}
                </FormAction>
              )}
            </>
          ) : (
            <>
              <Titre niveau={2}>{t("prochain")}</Titre>
              <strong className={css.montant}>{a.montant}</strong>
              <Texte taille={16}>{t("date", { date: a.prochainPaiement })}</Texte>
              {a.rythme === "mois" && a.etat.genre === "actif" && !bientot ? (
                <BoutonLien variante="s" href={route("ProPaiement")}>
                  {t("annee")}
                </BoutonLien>
              ) : null}
            </>
          )}
        </Carte>
        <Carte>
          <Titre niveau={2}>{t("utilisation", { deMois: usage.deMois })}</Titre>
          <Texte taille={16}>{t("jeux", { faits: usage.faits, max: usage.max })}</Texte>
          <Barre valeur={usage.max ? Math.min(100, Math.round((usage.faits * 100) / usage.max)) : 100} />
          <Texte taille={15} gris>
            {t("repart", { date: usage.repart })}
          </Texte>
        </Carte>
      </Grille>
      {a || recus.length ? (
        <Carte>
          <Rang repartir="entre">
            <Titre niveau={2}>{t("recus")}</Titre>
            {/* La maquette n'a pas ce lien, mais la page de paiement promet le remboursement sur demande. */}
            {exemple || !recus.length ? null : <Lien href={route("AboRembourse")}>{g("remboursement")}</Lien>}
            {(a || carte) && !bientot ? <Lien href={route("PrfCarte")}>{t("carte")}</Lien> : null}
          </Rang>
          {recus.length ? (
            <Tableau legende={t("recus")} entetes={[t("colonnes.date"), t("colonnes.offre"), t("colonnes.montant"), t("colonnes.statut")]}>
              {recus.map((r) => (
                <tr key={r.numero}>
                  {/* La maquette n'a pas de colonne pour ouvrir un reçu : sur la vraie page, la date est le lien. */}
                  <th scope="row">{exemple || r.etat === "echec" ? r.date : <Lien href={route("AboRecu", { numero: r.numero })}>{r.date}</Lien>}</th>
                  <td>{t("offre")}</td>
                  <td>{r.montant}</td>
                  <td>
                    <Etiquette ton={TON_RECU[r.etat]}>{g(`statuts.${r.etat}`)}</Etiquette>
                  </td>
                </tr>
              ))}
            </Tableau>
          ) : (
            <Texte>{g("aucunRecu")}</Texte>
          )}
        </Carte>
      ) : null}
      {genre === "ecole" ? null : (
        <CodeEcole titre={t("ecoleTitre")} texte={t(a ? "ecoleTexte" : "ecoleGratuite")} exemple={exemple}>
          {a && a.etat.genre !== "arret" && !bientot ? (
            <BoutonLien variante="r" href={route("PrfArret")}>
              {t("arreter")}
            </BoutonLien>
          ) : null}
        </CodeEcole>
      )}
    </CoqueAbo>
  );
}
