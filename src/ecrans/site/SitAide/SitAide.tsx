import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, Grille, Lien, Rang, Titre } from "@/ui";
import { PageSite } from "../Vitrine";
import { fichesAide, GROUPES } from "./articles";
import { Recherche } from "./Formulaire";

export function SitAide({ question }: { question?: string }) {
  const t = useTranslations("site.SitAide");
  const fiches = fichesAide();
  const titres = new Map(fiches.map((f) => [f.cle, f.titre]));
  return (
    <PageSite>
      <Recherche
        fiches={fiches}
        question={question}
        fin={
          <Rang repartir="entre">
            <Titre niveau={2} aspect="bloc">
              {t("pasDeReponse")}
            </Titre>
            <BoutonLien grand href={route("Contact")}>
              {t("ecrire")}
            </BoutonLien>
          </Rang>
        }
      >
        <Grille min={280}>
          {(Object.keys(GROUPES) as (keyof typeof GROUPES)[]).map((g) => (
            <Carte key={g} fond="gris" ecart={4}>
              <Titre niveau={2}>{t(`groupes.${g}`)}</Titre>
              {GROUPES[g].map((cle) => (
                <Lien key={cle} href={route("SitArticle", { article: cle })}>
                  {titres.get(cle)}
                </Lien>
              ))}
            </Carte>
          ))}
        </Grille>
      </Recherche>
    </PageSite>
  );
}
