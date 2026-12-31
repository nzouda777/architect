import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { route } from "@/routes";
import { Aller, cx, RondIcone } from "@/ui";
import { PagePaiement } from "../Coque";
import type { Credit } from "@/ecrans/site/licence";
import type { Offre } from "../prix";
import css from "./PayOk.module.css";

export interface DernierPaiement {
  numero: string;
  courriel: string;
  prochain: string;
  total: string;
  sousTotal: string;
  credit: Credit | null;
  taxes: { nom: string; montant: string }[];
}
/** PayOk et ProOk. `courriel` : un reçu part vraiment par courriel. */
export function PayOk({ offre, paiement: p, enfants, courriel }: { offre: Offre; paiement: DernierPaiement; enfants: { prenom: string; nombre: number }; courriel: boolean }) {
  const t = useTranslations("pay.PayOk");
  return (
    <PagePaiement>
      <main className={css.contenu}>
        <RondIcone icone="coche" ton="reussite" taille={104} />
        <div className={css.haut}>
          <h1 className={css.titre}>{t("titre")}</h1>
          <p className={css.merci}>{offre === "pro" ? t("pro") : t("famille", enfants)}</p>
        </div>
        <section className={css.recu}>
          <dl className={css.lignes}>
            <dt>{t("abonnement")}</dt>
            <dd>{p.sousTotal}</dd>
            {p.credit ? (
              <>
                <dt>{t("credit", { genre: p.credit.genre })}</dt>
                <dd>{p.credit.montant}</dd>
              </>
            ) : null}
            {p.taxes.map((x) => (
              <Taxe key={x.nom} {...x} />
            ))}
            <dt className={css.fort}>{t("total")}</dt>
            <dd className={css.fort}>{p.total}</dd>
            <dt>{t("prochain")}</dt>
            <dd>{p.prochain}</dd>
          </dl>
        </section>
        <p className={css.courriel}>{courriel ? t.rich("courriel", { courriel: p.courriel, fort: (m: ReactNode) => <strong>{m}</strong> }) : t("sansCourriel")}</p>
        <div className={css.suite}>
          <Aller href={route(offre === "pro" ? "PrfAccueil" : "FamAccueil")} className={cx(css.bouton, css.jaune)}>
            {t(`suite.${offre}`)}
          </Aller>
          <Aller href={route("AboRecu", { numero: p.numero })} className={css.bouton}>
            {t("recu")}
          </Aller>
        </div>
      </main>
    </PagePaiement>
  );
}
const Taxe = ({ nom, montant }: { nom: string; montant: string }) => (
  <>
    <dt>{nom}</dt>
    <dd>{montant}</dd>
  </>
);
