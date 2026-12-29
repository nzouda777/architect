import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { refActive } from "@/ref/active";
import { Galerie } from "@/ref/composants/Galerie";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Composants", robots: { index: false, follow: false } };

export default function PageComposants() {
  if (!refActive()) notFound();
  return <Galerie />;
}
