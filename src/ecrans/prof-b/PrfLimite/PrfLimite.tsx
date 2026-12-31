import { useTranslations } from "next-intl";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { route } from "@/routes";
import { BoutonLien, Carte, EntetePage, Lien, Rang, Texte, Titre } from "@/ui";
import css from "./PrfLimite.module.css";

/** Chiffres du serveur : le quota de l'offre, sa date de remise à zéro et le prix. */
export type LimiteVue = { jeux: number; repart: string; prix: string; jeuxPro: number; /** Le site n'a pas encore de paiement. */ bientot?: boolean; /** Où relire les cours déjà déposés. Absent : maquette, ou aucun cours. */ cours?: string; /** Les exports du mois sont faits : combien, et où imprimer la fiche sans rien compter. */ exports?: { faits: number; imprimer: string } };

export function PrfLimite({ prof, vue: v }: { prof: Prof; vue: LimiteVue }) {
  const t = useTranslations("prof-b.PrfLimite");
  const x = v.exports;
  return (
    <CoqueProf prof={prof} actif={x ? "PrfBiblio" : "CoursIA"}>
      <EntetePage retour={<Lien href={route(x ? "PrfBiblio" : "CoursIA")}>{t(x ? "retourBiblio" : "retour")}</Lien>} titre={x ? t("titreExports", { n: x.faits }) : t("titre", { n: v.jeux })} sousTitre={t("sousTitre", { date: v.repart })} />
      <div className={css.moities}>
        <div className={css.moitie}>
          <Carte>
            <Titre niveau={2}>{t("gratuit")}</Titre>
            <Texte taille={16}>{x ? t("gratuitExports") : t("gratuitTexte", { n: v.jeux })}</Texte>
            <Rang>
              <BoutonLien variante="s" href={x ? x.imprimer : route("Studio")}>
                {t(x ? "imprimer" : "main")}
              </BoutonLien>
              <BoutonLien variante="s" href={route("PrfBiblio")}>
                {t("biblio")}
              </BoutonLien>
              {v.cours ? (
                <BoutonLien variante="s" href={v.cours}>
                  {t("cours")}
                </BoutonLien>
              ) : null}
            </Rang>
          </Carte>
        </div>
        <div className={css.moitie}>
          <Carte fond="bleu">
            <Titre niveau={2}>{t("pro")}</Titre>
            <div>{t.rich("prix", { montant: v.prix, fort: (x) => <strong className={css.prix}>{x}</strong> })}</div>
            <Texte taille={16}>{t("proTexte", { n: v.jeuxPro })}</Texte>
            {v.bientot ? (
              <Texte taille={16}>{t("bientot")}</Texte>
            ) : (
              <BoutonLien variante="y" grand bloc href={route("ProPaiement")}>
                {t("passer")}
              </BoutonLien>
            )}
          </Carte>
        </div>
      </div>
    </CoqueProf>
  );
}
