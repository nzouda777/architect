import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { baseAuth, avecSysteme, t, type Tx } from "@/server/db";

/** Arrêts rapides, réglés par l'équipe. Vrai : le service est arrêté. */
export const SERVICES = ["inscription", "ia", "paiement", "tournois"] as const;
export type Service = (typeof SERVICES)[number];

export async function servicesArretes(): Promise<Record<Service, boolean>> {
  const lignes = await avecSysteme("arrets rapides", (tx) => tx.select({ cle: t.platformSettings.key, valeur: t.platformSettings.value }).from(t.platformSettings).where(inArray(t.platformSettings.key, SERVICES.map((s) => `arret.${s}`))));
  return Object.fromEntries(SERVICES.map((s) => [s, lignes.find((l) => l.cle === `arret.${s}`)?.valeur === true])) as Record<Service, boolean>;
}
/** Pendant l'entretien, tout service est arrêté. */
export const estArrete = async (service: Service): Promise<boolean> => (await enEntretien()) || (await servicesArretes())[service];

// ---------------------------------------------------------------- Mode entretien

const ENTRETIEN = "entretien";
/** Une instance qui ne connaît pas encore le changement s'aligne en cinq secondes au plus. */
const MEMOIRE_MS = 5_000;
let memoire: { jusqua: number; pose: Promise<boolean> } | undefined;

/** Lu par `src/server/acces/cadre.ts` à chaque page, action et route. Base muette : l'erreur remonte, et la personne voit la page de panne. */
export function enEntretien(): Promise<boolean> {
  if (!memoire || memoire.jusqua < Date.now()) {
    const pose = avecSysteme("mode entretien", async (tx) => (await tx.select({ v: t.platformSettings.value }).from(t.platformSettings).where(eq(t.platformSettings.key, ENTRETIEN)))[0]?.v === true);
    const lue = { jusqua: Date.now() + MEMOIRE_MS, pose };
    memoire = lue;
    pose.catch(() => {
      if (memoire === lue) memoire = undefined;
    });
  }
  return memoire.pose;
}
export const oublierEntretien = () => {
  memoire = undefined;
};
/** Pose ou retire le drapeau. Avec la transaction d'une personne, la base vérifie son rôle. */
export async function poserEntretien(actif: boolean, tx?: Tx): Promise<void> {
  const set = { value: actif, updatedAt: new Date() };
  const ecrire = (x: Tx) => x.insert(t.platformSettings).values({ key: ENTRETIEN, ...set }).onConflictDoUpdate({ target: t.platformSettings.key, set });
  await (tx ? ecrire(tx) : avecSysteme("mode entretien", ecrire));
  oublierEntretien();
}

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
