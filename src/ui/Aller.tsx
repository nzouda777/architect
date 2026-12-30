import Link from "next/link";
import type { ComponentProps } from "react";
import { estPageStripe } from "@/entetes";

export type AllerProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * Lien interne sans style. Pas de préchargement : beaucoup de liens mènent à des pages privées,
 * et les écoles ont souvent un réseau lent.
 * Une page de paiement se charge en entier : elle seule permet Stripe, et les règles d'une page durent jusqu'au prochain chargement.
 */
export function Aller({ prefetch = false, ...reste }: AllerProps) {
  if (estPageStripe(reste.href)) {
    const { href, children, className, id, title, "aria-label": nom, "aria-current": courant } = reste;
    return (
      <a href={href} className={className} id={id} title={title} aria-label={nom} aria-current={courant}>
        {children}
      </a>
    );
  }
  return <Link prefetch={prefetch} {...reste} />;
}
