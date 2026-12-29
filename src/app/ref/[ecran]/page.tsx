import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { refActive } from "@/ref/active";
import { chargeur } from "@/ref/registre";

// Lu à chaque demande : la même build sert au contrôle et au déploiement.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PageRef({ params }: { params: Promise<{ ecran: string }> }) {
  if (!refActive()) notFound();
  const charger = chargeur((await params).ecran);
  if (!charger) notFound();
  return charger();
}
