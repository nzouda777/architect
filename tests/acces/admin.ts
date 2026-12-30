import { t } from "@/server/db";
import { uuidV7 } from "@/server/db/uuid";
import { proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

async function ecrire<T>(faire: (p: Awaited<ReturnType<typeof proprietaire>>) => Promise<T>): Promise<T> {
  const p = await proprietaire();
  try {
    return await faire(p);
  } finally {
    await p.fermer();
  }
}
const alerte = (m: Monde) => ecrire(async (p) => (await p.db.insert(t.securityAlerts).values({ kind: "incident", networkHmac: `r-${m.marque}`, networkPrefix: "203.0.113.x", details: {} }).returning())[0]!.id);
const tentative = (outcome: "bloque" | "reussi") => ecrire(async (p) => (await p.db.insert(t.authEvents).values({ space: "famille", outcome, reason: outcome === "bloque" ? "trop_dessais" : "reussi" }).returning())[0]!.id);
const plateforme = "Réglage de toute la plateforme, réservé au rôle administration";

export const cas: CasDuLot = {
  "admin.reglerAlerte": { valide: async (m) => ({ alerte: await alerte(m), choix: "classer" }), autre: () => ({ alerte: uuidV7(), choix: "classer" }) },
  "admin.debloquerCompte": { valide: async () => ({ tentative: await tentative("bloque") }), autre: async () => ({ tentative: await tentative("reussi") }) },
  "admin.changerDomaine": { valide: () => ({ domaine: "essai-cas.ca", regle: "refuse" }), sansObjet: plateforme },
  "admin.oterDomaine": { valide: () => ({ domaine: "essai-cas.ca" }), sansObjet: plateforme },
  "admin.changerRegle": { valide: () => ({ regle: "etiquettes", actif: true }), sansObjet: plateforme },
  "admin.testerAdresse": { valide: () => ({ courriel: "a@yopmail.com" }), sansObjet: "Ne lit aucune personne" },
  "admin.AdmSecurite": { valide: () => ({}), sansObjet: plateforme },
  "admin.AdmDomaines": { valide: () => ({}), sansObjet: plateforme },
  "admin.exporterTentatives": { valide: () => ({}), sansObjet: plateforme },
};
