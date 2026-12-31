import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Note } from "@/ui";

/** Le geste demande un code récent : le confirmer, puis revenir à ce paiement. */
export function CodeRecent({ id }: { id: string }) {
  const t = useTranslations("admin.AdmPaiement");
  return (
    <>
      <Note ton="attente" annonce>
        {t("code")}
      </Note>
      <BoutonLien variante="y" bloc href={`${route("CptDouble")}?confirmer=1&suite=${encodeURIComponent(route("AdmPaiement", { id }))}`}>
        {t("entrerCode")}
      </BoutonLien>
    </>
  );
}
