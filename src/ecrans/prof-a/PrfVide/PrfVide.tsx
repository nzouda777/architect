import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, EntetePage, Grille, Lien, Note, RondIcone, Texte, Titre } from "@/ui";
import { Lecon } from "../Lecon";
import { CoqueProf, type Prof } from "../commun";

/** Première visite : tant qu'aucune classe n'a d'élève. `classe` : la classe déjà créée. */
export function PrfVide({ prof, prenom, classe, tableau }: { prof: Prof; prenom: string; classe: string | null; tableau: string | null }) {
  const t = useTranslations("prof-a.PrfVide");
  return (
    <CoqueProf prof={prof} actif="PrfAccueil">
      <EntetePage titre={t("bienvenue", { prenom })} sousTitre={t("sousTitre")} />
      <Lecon />
      <Grille min={260}>
        <Carte>
          <RondIcone icone="groupe" taille={72} />
          <Titre niveau={2}>{t("etape1")}</Titre>
          <Texte taille={16}>{t("etape1Detail")}</Texte>
          {classe ? (
            <BoutonLien variante="s" bloc href={route("Classe", { id: classe })}>
              {t("ouvrirMaClasse")}
            </BoutonLien>
          ) : (
            <BoutonLien variante="y" bloc href={route("PrfNouvelle")}>
              {t("creerMaClasse")}
            </BoutonLien>
          )}
        </Carte>
        <Carte>
          <RondIcone icone="personne" taille={72} />
          <Titre niveau={2}>{t("etape2")}</Titre>
          <Texte taille={16}>{t("etape2Detail")}</Texte>
          <BoutonLien variante={classe ? "y" : "s"} bloc href={classe ? route("PrfEleves", { id: classe }) : route("PrfNouvelle")}>
            {t("ajouterDesEleves")}
          </BoutonLien>
        </Carte>
        <Carte>
          <RondIcone icone="drapeau" taille={72} />
          <Titre niveau={2}>{t("etape3")}</Titre>
          <Texte taille={16}>{t("etape3Detail")}</Texte>
          <BoutonLien variante="s" bloc href={route("PrfBiblio")}>
            {t("choisirUnJeu")}
          </BoutonLien>
        </Carte>
      </Grille>
      <Note icone="question">
        {t("pasEncore")} <Lien href={tableau ? route("PrfDirect", { id: tableau }) : route("PrfMateriel")}>{t("essayer")}</Lien>
      </Note>
    </CoqueProf>
  );
}
