import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, Etiquette, Grille, Icone, Lien, Ligne, Logo, Note, Pile, Rang, Texte, TitreDetail } from "@/ui";
import { estAPayer, TONS, type StatutFacture } from "../types";
import css from "./EcoFacture.module.css";

export interface DonneesFacture {
  numero: string;
  date: string;
  statut: StatutFacture;
  echeance: string | null;
  payeeLe: string | null;
  client: { nom: string; adresse: string; bon: string | null };
  ligne: string;
  sousTotal: string;
  taxes: { nom: string; montant: string }[];
  vendeur: { nom: string; adresse: string | null; taxes: string };
  total: string;
  pdf: string;
  /** La maquette annonce un virement par Stripe. Stripe n'en reçoit pas en dollars canadiens : l'équipe donne les coordonnées. */
  maquette?: boolean;
}

export function EcoFacture({ numero, date, statut, echeance, payeeLe, client, ligne, sousTotal, taxes, vendeur, total, pdf, maquette }: DonneesFacture) {
  const t = useTranslations("ecole.EcoFacture");
  const aPayer = estAPayer(statut);
  return (
    <div className={css.page}>
      <main className={css.colonne}>
        <Rang repartir="entre">
          <Lien href={route("EcoLicence")}>{t("retour")}</Lien>
          <Rang>
            <BoutonLien variante="s" href={pdf} download>
              <Icone nom="telecharger" />
              {t("pdf")}
            </BoutonLien>
            {aPayer ? (
              <BoutonLien variante="y" href={route("EcoCarte")}>
                {t("carte")}
              </BoutonLien>
            ) : null}
          </Rang>
        </Rang>
        <Carte marge={34}>
          <Rang repartir="entre">
            <Logo taille="page" surClair />
            <Etiquette ton={TONS[statut]}>{statut === "ouverte" && echeance ? t("avant", { date: echeance }) : statut === "payee" && payeeLe ? t("payee", { date: payeeLe }) : t(`statut.${statut}`)}</Etiquette>
          </Rang>
          <h1 className={css.titre}>{t("titre", { numero })}</h1>
          <Texte taille={15} gris>
            {date}
          </Texte>
          <Grille min={240}>
            <Pile ecart={4}>
              <Texte taille={15} gris>
                {t("client")}
              </Texte>
              <p className={css.nom}>{client.nom}</p>
              <Texte taille={16}>
                {client.adresse}
                {client.bon ? (
                  <>
                    <br />
                    {t("bon", { numero: client.bon })}
                  </>
                ) : null}
              </Texte>
            </Pile>
            <Pile ecart={4}>
              <Texte taille={15} gris>
                {t("vendeur")}
              </Texte>
              <p className={css.nom}>{vendeur.nom}</p>
              <Texte taille={16}>
                {vendeur.adresse ? (
                  <>
                    {vendeur.adresse}
                    <br />
                  </>
                ) : null}
                {vendeur.taxes}
              </Texte>
            </Pile>
          </Grille>
          <div>
            <Ligne premiere droite={sousTotal}>
              {ligne}
            </Ligne>
            {taxes.map((x) => (
              <Ligne key={x.nom} droite={x.montant}>
                {x.nom}
              </Ligne>
            ))}
            <Ligne droite={<strong className={css.total}>{total}</strong>}>
              <TitreDetail titre={t("total")} />
            </Ligne>
          </div>
          {aPayer ? <Note icone="carteBancaire">{t(maquette ? "virementMaquette" : "virement")}</Note> : null}
        </Carte>
      </main>
    </div>
  );
}
