import { useTranslations } from "next-intl";
import { Carte, CoqueEspace, EntetePage, Rang, type EntreeEnseignant, type Utilisateur } from "@/ui";
import css from "./EtatCharge.module.css";

/** Écran d'attente d'une page enseignante. Sans `titre` ni `quoi`, c'est celui des défis. */
export function EtatCharge({ utilisateur, classe, actif = "PrfDefis", titre, quoi }: { utilisateur: Utilisateur; classe?: string; actif?: EntreeEnseignant | null; titre?: string; quoi?: string }) {
  const t = useTranslations("sys.EtatCharge");
  return (
    <CoqueEspace espace="enseignant" actif={actif ?? undefined} classe={classe} utilisateur={utilisateur}>
      <EntetePage titre={titre ?? t("defis")} />
      <div role="status" aria-label={quoi ?? (titre ? t("chargement") : t("chargementDesDefis"))}>
        <Carte ecart={26}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Rang key={i} uneLigne>
              <span className={css.long} />
              <span className={css.court} />
              <span className={css.moyen} />
            </Rang>
          ))}
        </Carte>
      </div>
    </CoqueEspace>
  );
}
