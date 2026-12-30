import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { refActive } from "@/ref/active";
import { Coque } from "@/ref/composants/Coque";
import { estCoque } from "@/ref/composants/coques";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Coque", robots: { index: false, follow: false } };

export default async function PageCoque({ params }: { params: Promise<{ coque: string }> }) {
  if (!refActive()) notFound();
  const { coque } = await params;
  if (!estCoque(coque)) notFound();
  return <Coque nom={coque} />;
}
