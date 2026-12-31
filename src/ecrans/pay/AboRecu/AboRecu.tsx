import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { Bouton, BoutonLien, Carte, Etiquette, Grille, Icone, Lien, Ligne, Pile, Rang, Texte, TitreDetail } from "@/ui";
import { PagePaiement } from "../Coque";
import type { Credit } from "@/ecrans/site/licence";
import type { Offre } from "../prix";
import css from "./AboRecu.module.css";

export interface DonneesRecu {
  numero: string;
  offre: Offre;
  rembourse: boolean;
  client: { nom: string; courriel: string; lieu: string };
  vendeur: { nom: string; adresse: string; taxes: string };
  ligne: string;
  sousTotal: string;
  credit: Credit | null;
  taxes: { nom: string; montant: string }[];
  total: string;
  rendu: string | null;
  carte: string | null;
  date: string;
}

/** `pdf` : adresse du fichier. Absente sur `/ref`. */
export function AboRecu({ recu: r, pdf }: { recu: DonneesRecu; pdf?: string }) {
  const t = useTranslations("pay.AboRecu");
  const telecharger = (
    <>
      <Icone nom="telecharger" />
      {t("pdf")}
    </>
  );
  return (
    <PagePaiement>
      <main className={css.contenu}>
        <Rang repartir="entre">
          <Lien href={route(r.offre === "pro" ? "PrfAbonnement" : "AboGestion")}>{t("retour")}</Lien>
          {pdf ? (
            <BoutonLien variante="s" href={pdf} download>
              {telecharger}
            </BoutonLien>
          ) : (
            <Bouton variante="s">{telecharger}</Bouton>
          )}
        </Rang>
        <Carte marge={34}>
          <Rang repartir="entre">
            <Pile ecart={4}>
              <h1 className={css.titre}>{t("titre")}</h1>
              <Texte taille={16}>{t("numero", { numero: r.numero })}</Texte>
            </Pile>
            <Etiquette ton={r.rembourse ? "neutre" : "reussite"}>{t(r.rembourse ? "rembourse" : "paye")}</Etiquette>
          </Rang>
          <Grille min={240}>
            <Pile ecart={4}>
              <Texte taille={15} gris>
                {t("payePar")}
              </Texte>
              <p className={css.nom}>{r.client.nom}</p>
              <Texte taille={16} className={css.long}>
                {r.client.courriel}
                <br />
                {r.client.lieu}
              </Texte>
            </Pile>
            <Pile ecart={4}>
              <Texte taille={15} gris>
                {t("venduPar")}
              </Texte>
              <p className={css.nom}>{r.vendeur.nom}</p>
              <Texte taille={16}>
                {r.vendeur.adresse}
                <br />
                {r.vendeur.taxes}
              </Texte>
            </Pile>
          </Grille>
          <div>
            <Ligne premiere droite={r.sousTotal}>
              {r.ligne}
            </Ligne>
            {r.credit ? <Ligne droite={r.credit.montant}>{t("credit", { genre: r.credit.genre })}</Ligne> : null}
            {r.taxes.map((x) => (
              <Ligne key={x.nom} droite={x.montant}>
                {x.nom}
              </Ligne>
            ))}
            <Ligne droite={<strong className={css.total}>{r.total}</strong>}>
              <TitreDetail titre={t("total")} detail={r.carte ? t("carte", { fin: r.carte, date: r.date }) : t("le", { date: r.date })} />
            </Ligne>
            {r.rendu ? <Ligne droite={r.rendu}>{t("rendu")}</Ligne> : null}
          </div>
        </Carte>
      </main>
    </PagePaiement>
  );
}
