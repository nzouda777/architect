import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { messages, type Lot } from "@/messages";

/**
 * Envoie au navigateur les textes communs et ceux des lots demandés, pas ceux de toute l'application.
 * À placer autour d'un écran qui a des composants « use client ». Le serveur, lui, voit tous les textes.
 */
export function Textes({ lots, children }: { lots: readonly Lot[]; children: ReactNode }) {
  const choisis = Object.fromEntries(lots.map((l) => [l, messages[l]]));
  return <NextIntlClientProvider messages={{ commun: messages.commun, ...choisis }}>{children}</NextIntlClientProvider>;
}
