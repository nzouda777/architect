"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { route } from "@/routes";
import { offrirAbonnement, retirerAbonnement } from "@/server/actions/administration";
import { Carte, Ligne, Liste, Note, Texte, Titre } from "@/ui";
import { ChoixDuree } from "../Geste/ChoixDuree";
import { Geste } from "../Geste/Geste";

type Offre = "pro" | "famille";
export interface AbonnementFiche {
  lignes: { offre: Offre; etat: "gratuit" | "ecole" | "paye" | "fin" | "echec" | "offert"; date: string }[];
  /** Cadeaux en cours que cette personne de l'équipe peut retirer. */
  retirer: { id: string; offre: Offre }[];
  /** Offres sans cadeau en cours. `null` : ce rôle, ou ce compte, ne permet pas d'offrir. */
  offrir: { offres: Offre[]; payees: Offre[]; premier: string; dernier: string } | null;
}

/** L'état de l'abonnement d'un compte, et ce que l'administration peut offrir. Aucun montant : rien ne passe par le paiement. */
export function Abonnement({ compte, lignes, retirer, offrir }: AbonnementFiche & { compte: string }) {
  const t = useTranslations("admin.AdmFiche.abonnement");
  return (
    <Carte>
      <Titre niveau={2}>{t("titre")}</Titre>
      <div>
        {lignes.map((x, i) => (
          <Ligne key={x.offre} premiere={i === 0} droite={t(`etats.${x.etat}`, { date: x.date })}>
            {t(`offres.${x.offre}`)}
          </Ligne>
        ))}
      </div>
      {offrir ? <Offrir key={offrir.offres.join()} compte={compte} {...offrir} /> : null}
      {retirer.map((x) => (
        <Geste
          key={x.id}
          action={retirerAbonnement}
          champs={{ cadeau: x.id }}
          chemin={route("AdmFiche", { id: compte })}
          nom={t("retirer", { offre: t(`offres.${x.offre}`) })}
          variante="r"
          motif
          reussi={(d) => (d.etat === "retire" ? t("retire") : null)}
          refuse={() => t("dejaRetire")}
        >
          <Texte>{t("retirerDetail")}</Texte>
        </Geste>
      ))}
    </Carte>
  );
}

function Offrir({ compte, offres, payees, premier, dernier }: NonNullable<AbonnementFiche["offrir"]> & { compte: string }) {
  const t = useTranslations("admin.AdmFiche.abonnement");
  const [offre, setOffre] = useState<Offre>(offres[0]!);
  return (
    <Geste
      action={offrirAbonnement}
      champs={{ compte }}
      chemin={route("AdmFiche", { id: compte })}
      nom={t("offrir")}
      envoyer={t("envoyer")}
      motif
      reussi={(d) => (d.etat === "offert" ? t("fait", { date: d.date }) : null)}
      refuse={(d) => (d.etat === "offert" ? null : t(`refus.${d.etat}`))}
      erreurs={(c) => (c.date ? t("refus.date") : null)}
    >
      <Texte>{t("offrirDetail")}</Texte>
      <Liste etiquette={t("offre")} name="offre" value={offre} onChange={(e) => setOffre(e.target.value as Offre)}>
        {offres.map((x) => (
          <option key={x} value={x}>
            {t(`offres.${x}`)}
          </option>
        ))}
      </Liste>
      {payees.includes(offre) ? <Note ton="attente">{t("dejaPaye", { offre: t(`offres.${offre}`) })}</Note> : null}
      <ChoixDuree premier={premier} dernier={dernier} />
    </Geste>
  );
}
