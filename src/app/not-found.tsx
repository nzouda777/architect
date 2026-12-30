import type { Metadata } from "next";
import { Sit404 } from "@/ecrans/sys/Sit404/Sit404";
import { messages } from "@/messages";

export const metadata: Metadata = { title: messages.site.Sit404.ongletTitre };

/** La page 404 de Next.js ajoute un style en ligne que notre politique de sécurité refuse : celle-ci la remplace partout. */
export default function Introuvable() {
  return <Sit404 />;
}
