import { useTranslations } from "next-intl";
import { Carte, CoqueEspace, EntetePage, Tableau, type Utilisateur } from "@/ui";
import { Annulable } from "./Annulable";

/** Après une suppression. Dans l'application, le même message s'affiche sous PrfDefis. */
export function EtatEnreg({ utilisateur, classe, defis, supprime }: { utilisateur: Utilisateur; classe?: string; defis: readonly { id: string; titre: string; classe: string; rendre: string }[]; supprime: string }) {
  const t = useTranslations("sys.EtatEnreg");
  return (
    <CoqueEspace espace="enseignant" actif="PrfDefis" classe={classe} utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} />
      <Carte>
        <Tableau legende={t("titre")} entetes={[t("defi"), t("classe"), t("aRendre")]}>
          {defis.map((d) => (
            <tr key={d.id}>
              <th scope="row">{d.titre}</th>
              <td>{d.classe}</td>
              <td>{d.rendre}</td>
            </tr>
          ))}
        </Tableau>
      </Carte>
      <Annulable titre={supprime} />
    </CoqueEspace>
  );
}
