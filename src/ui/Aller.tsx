import Link from "next/link";
import type { ComponentProps } from "react";

export type AllerProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * Lien interne sans style. Pas de préchargement : beaucoup de liens mènent à des pages privées,
 * et les écoles ont souvent un réseau lent.
 */
export function Aller({ prefetch = false, ...reste }: AllerProps) {
  return <Link prefetch={prefetch} {...reste} />;
}
