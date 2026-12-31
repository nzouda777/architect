import { useTranslations } from "next-intl";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { route } from "@/routes";
import { BoutonLien, Carte, EntetePage, Lien, Rang, Texte, Titre } from "@/ui";
import css from "./PrfLimite.module.css";

/** Chiffres du serveur : le quota de l'offre, sa date de remise à zéro et le prix. */
export type LimiteVue = { jeux: number; repart: string; prix: string; jeuxPro: number; /** Où relire les cours déjà déposés. Absent : maquette, ou aucun cours. */ cours?: string };

export function PrfLimite({ prof, vue: v }: { prof: Prof; vue: LimiteVue }) {
  const t = useTranslations("prof-b.PrfLimite");
  return (
    <CoqueProf prof={prof} actif="CoursIA">
      <EntetePage retour={<Lien href={route("CoursIA")}>{t("retour")}</Lien>} titre={t("titre", { n: v.jeux })} sousTitre={t("sousTitre", { date: v.repart })} />
      <div className={css.moities}>
        <div className={css.moitie}>
          <Carte>
            <Titre niveau={2}>{t("gratuit")}</Titre>
            <Texte taille={16}>{t("gratuitTexte", { n: v.jeux })}</Texte>
            <Rang>
              <BoutonLien variante="s" href={route("Studio")}>
                {t("main")}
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
            <BoutonLien variante="y" grand bloc href={route("ProPaiement")}>
              {t("passer")}
            </BoutonLien>
          </Carte>
        </div>
      </div>
    </CoqueProf>
  );
}
