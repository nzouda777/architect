import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, EntetePage, Pile, Rang, RondIcone, Texte, Titre } from "@/ui";
import { CoqueProf, type Prof } from "../commun";

export type DefiDonne = { id: string; jeu: string; titre: string; eleves: number; ouvre: string | null; rendre: string | null };

export function PrfDefiOk({ prof, defi: d }: { prof: Prof; defi: DefiDonne }) {
  const t = useTranslations("prof-a.PrfDefiOk");
  return (
    <CoqueProf prof={prof} actif="PrfDefis">
      <EntetePage titre={t("titre", { n: d.eleves })} sousTitre={d.ouvre ? t("ouvreLe", { date: d.ouvre }) : t("ouvert")} />
      <Carte>
        <Rang>
          <RondIcone icone="coche" ton="reussite" />
          <Pile ecart={4}>
            <Titre niveau={2}>{d.titre}</Titre>
            <Texte taille={16}>{d.rendre ? t("aRendre", { date: d.rendre }) : t("sansDate")}</Texte>
          </Pile>
        </Rang>
        <Rang>
          <BoutonLien href={route("PrfDefis")}>{t("voirMesDefis")}</BoutonLien>
          <BoutonLien variante="s" href={route("PrfDirect", { id: d.id })}>
            {t("jouerAuTableau")}
          </BoutonLien>
          <BoutonLien variante="s" href={route("PrfExport", { id: d.jeu })}>
            {t("imprimer")}
          </BoutonLien>
        </Rang>
      </Carte>
    </CoqueProf>
  );
}
