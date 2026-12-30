"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { route } from "@/routes";
import { Bouton, BoutonLien, CoqueEspace, EntetePage, Note, Rang, type EntreeEnseignant, type Utilisateur } from "@/ui";

/** Une page enseignante n'a pas pu être lue. Sans `titre` ni `quoi`, c'est celle des défis. */
export function EtatErreur({ utilisateur, classe, actif = "PrfDefis", titre, quoi }: { utilisateur: Utilisateur; classe?: string; actif?: EntreeEnseignant | null; titre?: string; quoi?: string }) {
  const t = useTranslations("sys.EtatErreur");
  const router = useRouter();
  const [enCours, relire] = useTransition();
  return (
    <CoqueEspace espace="enseignant" actif={actif ?? undefined} classe={classe} utilisateur={utilisateur}>
      <EntetePage titre={titre ?? t("titre")} />
      <Note ton="alerte" icone="attention">
        <strong>{quoi ?? t("defis")}</strong> {t("rienPerdu")}
      </Note>
      <Rang>
        <Bouton enCours={enCours} onClick={() => relire(() => router.refresh())}>
          {t("reessayer")}
        </Bouton>
        <BoutonLien variante="s" href={route("SitStatut")}>
          {t("service")}
        </BoutonLien>
      </Rang>
    </CoqueEspace>
  );
}
