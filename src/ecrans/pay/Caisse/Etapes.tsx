"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactNode } from "react";
import { Rang, RondIcone, Texte, Titre } from "@/ui";
import { PagePaiement } from "../Coque";
import css from "./Etapes.module.css";

/** Par-dessus la page : le formulaire reste en place dessous, Stripe en a besoin jusqu'à la fin. */
export function ParDessus({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1} className={css.dessus}>
      {children}
    </div>
  );
}

/** PayAttente. */
export function EnCours({ lent, children }: { lent?: boolean; children?: ReactNode }) {
  const t = useTranslations("pay.PayAttente");
  return (
    <PagePaiement>
      <main className={css.attente}>
        <svg className={css.tourne} width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
          <circle cx="48" cy="48" r="40" fill="none" stroke="#CBD4FF" strokeWidth="12" />
          <path d="M48 8A40 40 0 0 1 88 48" fill="none" stroke="#2340C8" strokeWidth="12" strokeLinecap="round" />
        </svg>
        <Titre>{t("titre")}</Titre>
        <Texte taille={19} role="status">
          {t(lent ? "lent" : "texte")}
        </Texte>
        {children}
      </main>
    </PagePaiement>
  );
}

/** Pay3DS. Avec Stripe, la banque montre sa propre fenêtre : cet écran ne sert qu'au double local et à `/ref`. */
export function Verification({ total, fin4, approuver, annuler }: { total: string | null; fin4: string; approuver?: () => void; annuler?: () => void }) {
  const t = useTranslations("pay.Pay3DS");
  const fort = (mots: ReactNode) => <strong>{mots}</strong>;
  return (
    <PagePaiement>
      <main className={css.banque}>
        <div role="dialog" aria-modal="true" aria-label={t("nom")} className={css.boite}>
          <Rang uneLigne>
            <RondIcone icone="bouclier" taille={64} />
            <h2 className={css.titre}>{t("titre")}</h2>
          </Rang>
          <Texte taille={17}>{total ? t.rich("texte", { total, fort }) : t("texteCarte")}</Texte>
          <p className={css.carte}>{t.rich("carte", { fin: fin4, fort })}</p>
          <button type="button" onClick={approuver} className={css.oui}>
            {t("approuver")}
          </button>
          <button type="button" onClick={annuler} className={css.non}>
            {t("annuler")}
          </button>
        </div>
      </main>
    </PagePaiement>
  );
}
