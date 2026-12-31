import { useTranslations } from "next-intl";
import type { Source } from "@/jeux/moteur";
import type { DonneesIntro } from "@/jeux/partie";
import { route } from "@/routes";
import { BoutonLien, Lien, Rang, Texte, Titre } from "@/ui";
import type { CleJeu } from "../SitJeux/jeux";
import { PageSite, Section } from "../Vitrine";
import { Essayer } from "./Essayer";
import css from "./EssaiJeu.module.css";

/** Un jeu du catalogue, à essayer sans compte. Tout se passe dans le navigateur. Absent des maquettes : voir docs/decisions.md. `contenu` nul : l'équipe a fermé ce jeu. */
export function EssaiJeu({ jeu, contenu }: { jeu: CleJeu; contenu: { intro: DonneesIntro; source: Source } | null }) {
  const t = useTranslations("site.EssaiJeu");
  const nom = useTranslations("site.SitJeux.jeux")(`${jeu}.nom`);
  return (
    <PageSite>
      <Section pile="serre">
        <Lien href={route("SitJeux")}>{t("retour")}</Lien>
        <Titre aspect="vitrine">{nom}</Titre>
        {contenu ? (
          <>
            <Texte taille={20}>{t("note")}</Texte>
            <div className={css.jeu}>
              <Essayer {...contenu} />
            </div>
          </>
        ) : (
          <>
            <Titre niveau={2} aspect="bloc">
              {t("ferme")}
            </Titre>
            <Texte taille={20}>{t("fermeTexte")}</Texte>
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
