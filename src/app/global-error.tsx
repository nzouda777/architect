"use client";

import { NextIntlClientProvider } from "next-intl";
import { SitPanne } from "@/ecrans/sys/SitPanne/SitPanne";
import commun from "@/messages/fr-CA/commun.json";
import { classesPolices } from "@/styles/polices";
import "@/styles/base.css";

/** Le cadre de l'application lui-même a échoué : cette page se suffit. Recharger tout refait le cadre. */
export default function PanneGenerale() {
  return (
    <html lang="fr-CA" className={classesPolices}>
      <body>
        <NextIntlClientProvider locale="fr-CA" messages={{ commun }}>
          <SitPanne />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
