import { useTranslations } from "next-intl";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { route } from "@/routes";
import { reprendreAbonnement } from "@/server/actions/pay";
import { BoutonLien, Rang } from "@/ui";
import { offreDuCadre, type CadreAbo } from "../Coque";
import { Suite } from "./Suite";

type Enfants = { prenom: string; nombre: number };

export function AboChange({ cadre, total, prochain, numero, courriel }: { cadre: CadreAbo; total: string; prochain: string; numero: string; courriel: boolean }) {
  const t = useTranslations("pay.AboChange");
  const c = useTranslations("pay.commun");
  return (
    <Suite cadre={cadre} retour={c("retour")} titre={t("titre")} sousTitre={t(courriel ? "sousTitre" : "sansCourriel", { total })} fait={t("offre", { offre: c(`offres.${offreDuCadre(cadre)}`) })} detail={t("prochain", { date: prochain })}>
      <Rang>
        <BoutonLien href={route("AboGestion")}>{t("voir")}</BoutonLien>
        <BoutonLien variante="s" href={route("AboRecu", { numero })}>
          {t("recu")}
        </BoutonLien>
      </Rang>
    </Suite>
  );
}

export function AboRegle({ cadre, total, prochain, numero }: { cadre: CadreAbo; total: string; prochain: string; numero: string }) {
  const t = useTranslations("pay.AboRegle");
  const c = useTranslations("pay.commun");
  return (
    <Suite cadre={cadre} retour={c("retour")} titre={t("titre")} sousTitre={t("sousTitre")} fait={t("paye", { total })} detail={t("prochain", { date: prochain })}>
      <Rang>
        <BoutonLien href={route("AboGestion")}>{t("voir")}</BoutonLien>
        <BoutonLien variante="s" href={route("AboRecu", { numero })}>
          {t("recu")}
        </BoutonLien>
      </Rang>
    </Suite>
  );
}

/** `jusquAu` nul : l'accès est déjà fini. `exemple` : le lien de la maquette, à la place du vrai geste. */
export function AboArrete({ cadre, jusquAu, enfants, courriel, exemple }: { cadre: CadreAbo; jusquAu: string | null; enfants: Enfants; courriel: boolean; exemple?: boolean }) {
  const t = useTranslations("pay.AboArrete");
  const c = useTranslations("pay.commun");
  const detail = jusquAu ? t("ensuite", enfants) : t("finiTexte");
  return (
    <Suite cadre={cadre} retour={c("retour")} titre={t("titre")} sousTitre={t("sousTitre")} fait={jusquAu ? t("acces", { date: jusquAu }) : t("fini")} detail={courriel ? `${detail} ${t("courriel")}` : detail}>
      <Rang>
        <BoutonLien href={route("FamAccueil")}>{t("accueil")}</BoutonLien>
        {exemple ? (
          <BoutonLien variante="s" href={route("AboGestion")}>
            {t("reprendre")}
          </BoutonLien>
        ) : jusquAu ? (
          <FormAction action={reprendreAbonnement} champs={{ offre: "famille" }} variante="s">
            {t("reprendre")}
          </FormAction>
        ) : null}
      </Rang>
    </Suite>
  );
}

export function PrfArrete({ cadre, jusquAu, courriel }: { cadre: CadreAbo; jusquAu: string | null; courriel: boolean }) {
  const t = useTranslations("pay.PrfArrete");
  const a = useTranslations("pay.AboArrete");
  const detail = t(jusquAu ? "ensuite" : "finiTexte");
  return (
    <Suite cadre={cadre} titre={a("titre")} sousTitre={a("sousTitre")} fait={jusquAu ? t("acces", { date: jusquAu }) : t("fini")} detail={courriel ? `${detail} ${a("courriel")}` : detail}>
      <BoutonLien href={route("PrfAccueil")}>{a("accueil")}</BoutonLien>
    </Suite>
  );
}

export function AboRembOk({ cadre, montant, date, etat, reponse, courriel }: { cadre: CadreAbo; montant: string; date: string; etat: "demande" | "transmis" | "rembourse" | "refuse"; reponse?: string | null; courriel: boolean }) {
  const t = useTranslations("pay.AboRembOk");
  const c = useTranslations("pay.commun");
  return (
    <Suite cadre={cadre} retour={c("retour")} titre={t(reponse ? "titreRefus" : "titre")} sousTitre={t(reponse ? "sousTitreRefus" : courriel ? "sousTitre" : "sansCourriel")} attente fait={t("ligne", { montant, date })} detail={reponse ? t("raison", { reponse }) : t(`statuts.${etat}`)}>
      <BoutonLien href={route("AboGestion")}>{t("retour")}</BoutonLien>
    </Suite>
  );
}
