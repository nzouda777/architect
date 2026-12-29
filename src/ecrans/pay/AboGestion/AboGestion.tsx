import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, CoqueEspace, EntetePage, Etiquette, Grille, Lien, Pile, Rang, Tableau, Texte, Titre, type Utilisateur } from "@/ui";
import css from "./AboGestion.module.css";

export type Abonnement = {
  offre: string;
  /** Montant déjà mis en forme par le serveur, à partir des cents. */
  montant: string;
  prochainPaiement: string;
  carte: { fin: string; expiration: string };
  recus: { numero: string; date: string; offre: string; montant: string }[];
};

export function AboGestion({ utilisateur, enfant, abonnement: a }: { utilisateur: Utilisateur; enfant: { id: string; prenom: string }; abonnement: Abonnement }) {
  const t = useTranslations("pay.AboGestion");
  return (
    <CoqueEspace espace="famille" actif="AboGestion" utilisateur={utilisateur} enfant={enfant}>
      <EntetePage titre={t("titre")} sousTitre={t("sousTitre", { offre: a.offre })} />
      <Grille min={300}>
        <Carte>
          <Titre niveau={2}>{t("prochain")}</Titre>
          <strong className={css.montant}>{a.montant}</strong>
          <Texte taille={16}>{t("date", { date: a.prochainPaiement })}</Texte>
          <BoutonLien variante="s" href={route("AboChanger")}>
            {t("changerOffre")}
          </BoutonLien>
        </Carte>
        <Carte>
          <Titre niveau={2}>{t("moyen")}</Titre>
          <Rang>
            <span className={css.carte}>{t("carte")}</span>
            <Pile ecart={0}>
              <p className={css.numero}>{t("finitPar", { fin: a.carte.fin })}</p>
              <Texte taille={15} gris>
                {t("expire", { date: a.carte.expiration })}
              </Texte>
            </Pile>
          </Rang>
          <BoutonLien variante="s" href={route("AboCarte")}>
            {t("changerCarte")}
          </BoutonLien>
        </Carte>
      </Grille>
      <Carte>
        <Rang repartir="entre">
          <Titre niveau={2}>{t("recus")}</Titre>
          <Lien href={route("AboRembourse")}>{t("remboursement")}</Lien>
        </Rang>
        <Tableau legende={t("recus")} entetes={[t("colonnes.date"), t("colonnes.offre"), t("colonnes.montant"), t("colonnes.statut"), ""]}>
          {a.recus.map((r) => (
            <tr key={r.numero}>
              <th scope="row">{r.date}</th>
              <td>{r.offre}</td>
              <td>{r.montant}</td>
              <td>
                <Etiquette ton="reussite">{t("paye")}</Etiquette>
              </td>
              <td>
                <Lien href={route("AboRecu", { numero: r.numero })}>{t("voirRecu")}</Lien>
              </td>
            </tr>
          ))}
        </Tableau>
      </Carte>
      <Carte>
        <Rang repartir="entre">
          <Pile ecart={4} className={css.arret}>
            <Titre niveau={3}>{t("arreterTitre")}</Titre>
            <Texte taille={16}>{t("arreterTexte", { prenom: enfant.prenom })}</Texte>
          </Pile>
          <BoutonLien variante="r" href={route("AboAnnuler")}>
            {t("arreter")}
          </BoutonLien>
        </Rang>
      </Carte>
    </CoqueEspace>
  );
}
