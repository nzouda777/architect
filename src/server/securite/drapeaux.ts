import "server-only";
import { inArray, sql } from "drizzle-orm";
import { baseAuth, avecSysteme, t } from "@/server/db";

/** Arrêts rapides, réglés par l'équipe. Vrai : le service est arrêté. */
export const SERVICES = ["inscription", "ia", "paiement", "tournois"] as const;
export type Service = (typeof SERVICES)[number];

export async function servicesArretes(): Promise<Record<Service, boolean>> {
  const lignes = await avecSysteme("arrets rapides", (tx) => tx.select({ cle: t.platformSettings.key, valeur: t.platformSettings.value }).from(t.platformSettings).where(inArray(t.platformSettings.key, SERVICES.map((s) => `arret.${s}`))));
  return Object.fromEntries(SERVICES.map((s) => [s, lignes.find((l) => l.cle === `arret.${s}`)?.valeur === true])) as Record<Service, boolean>;
}
export const estArrete = async (service: Service): Promise<boolean> => (await servicesArretes())[service];

/** Ferme toutes les sessions, adultes et élèves. Procédure d'incident : `docs/acces.md`. */
export async function deconnecterTous(): Promise<{ adultes: number; eleves: number }> {
  const r = await baseAuth().execute<{ adultes: number; eleves: number }>(sql`select * from connexion.fermer_tout()`);
  return { adultes: r.rows[0]?.adultes ?? 0, eleves: r.rows[0]?.eleves ?? 0 };
}

/** Arrête ou relance un service. */
export async function reglerArret(service: Service, arrete: boolean): Promise<void> {
  const set = { value: arrete, updatedAt: new Date() };
  await avecSysteme("arret rapide", (tx) => tx.insert(t.platformSettings).values({ key: `arret.${service}`, ...set }).onConflictDoUpdate({ target: t.platformSettings.key, set }));
}
