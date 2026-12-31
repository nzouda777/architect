import { useTranslations } from "next-intl";
import { CoqueProf, type Prof } from "@/ecrans/prof-a/commun";
import { route } from "@/routes";
import { BoutonLien, Carte, EntetePage, Lien, Pile, Rang, RondIcone, Texte, Titre } from "@/ui";
import type { Format } from "../contrats";
import { Telecharger } from "./Telecharger";

export type ExportOkVue = {
  format: Format;
  nom: string;
  pages: number;
  cas: "tout" | "niveaux" | "corrige" | "fiche";
  /** Le jeu, pour recommencer. Vide s'il a été supprimé. */
  jeu: string | null;
  /** Adresse du fichier. `null` : il n'existe plus, ou n'a jamais été fabriqué. */
  adresse: string | null;
  jusquAu?: string;
};

export function PrfExportOk({ prof, vue: v }: { prof: Prof; vue: ExportOkVue }) {
  const t = useTranslations("prof-b.PrfExportOk");
  const c = useTranslations("prof-b.commun");
  const format = useTranslations("prof-b.PrfExport");
  const autre = v.jeu ? route("PrfExport", { id: v.jeu }) : route("PrfBiblio");
  return (
    <CoqueProf prof={prof} actif="PrfBiblio">
      <EntetePage retour={<Lien href={route("PrfBiblio")}>{c("retourBiblio")}</Lien>} titre={v.adresse ? t("titre", { format: format(v.format) }) : t("absent")} sousTitre={v.adresse ? t("sousTitre", { nom: v.nom, pages: v.pages, format: v.format }) : undefined} />
      <Carte>
        {v.adresse ? (
          <>
            <Rang>
              <RondIcone icone="telecharger" ton="reussite" />
              <Pile ecart={4}>
                <Titre niveau={2}>{t("contenu", { cas: v.cas, format: v.format })}</Titre>
                <Texte taille={16}>{t("modifiable", { format: v.format })}</Texte>
                {v.jusquAu ? <Texte taille={15}>{t("jusquAu", { date: v.jusquAu })}</Texte> : null}
              </Pile>
            </Rang>
            <Rang>
              <Telecharger adresse={v.adresse} nom={v.nom}>{t("telecharger")}</Telecharger>
              <BoutonLien variante="s" grand href={autre}>
                {t("autre")}
              </BoutonLien>
            </Rang>
          </>
        ) : (
          <>
            <Texte taille={16}>{t("absentTexte")}</Texte>
            <Rang>
              <BoutonLien variante="s" grand href={autre}>
                {t("autre")}
              </BoutonLien>
            </Rang>
          </>
        )}
      </Carte>
    </CoqueProf>
  );
}
