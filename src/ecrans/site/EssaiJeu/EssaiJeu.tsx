import { useTranslations } from "next-intl";
import { JOUEUR_DEMO } from "@/ecrans/jeux/Monde/demonstration";
import { Monde } from "@/ecrans/jeux/Monde/Monde";
import { route } from "@/routes";
import { BoutonLien, Lien, Rang, Texte, Titre } from "@/ui";
import { jeuDuCatalogue, type CleJeu } from "../SitJeux/jeux";
import { PageSite, Section } from "../Vitrine";
import css from "./EssaiJeu.module.css";

/** Un jeu du catalogue, à essayer sans compte. Tout se passe dans le navigateur. Absent des maquettes : voir docs/decisions.md. */
export function EssaiJeu({ jeu }: { jeu: CleJeu }) {
  const t = useTranslations("site.EssaiJeu");
  const nom = useTranslations("site.SitJeux.jeux")(`${jeu}.nom`);
  const essai = jeuDuCatalogue(jeu)?.essai;
  return (
    <PageSite>
      <Section pile="serre">
        <Lien href={route("SitJeux")}>{t("retour")}</Lien>
        <Titre aspect="vitrine">{nom}</Titre>
        {essai ? (
          <>
            <Texte taille={20}>{t("note")}</Texte>
            <div className={css.jeu}>
              <Monde joueur={JOUEUR_DEMO} mission={{ classe: t("classe"), texte: t("mission", { jeu: nom }), jeu: essai }} integre />
            </div>
          </>
        ) : (
          <>
            <Titre niveau={2} aspect="bloc">
              {t("bientot")}
            </Titre>
            <Texte taille={20}>{t("bientotTexte", { jeu: nom })}</Texte>
            <Rang>
              <BoutonLien variante="y" grand href={route("SitJeux")}>
                {t("autres")}
              </BoutonLien>
            </Rang>
          </>
        )}
      </Section>
    </PageSite>
  );
}
