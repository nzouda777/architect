import "server-only";
import { and, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";

const JOUR = 86_400_000;
/** Rappel avant un renouvellement annuel : trente jours avant, une seule fois par période. */
export const RAPPEL_JOURS = 30;
/** Les abonnements à prévenir. Le courriel est MelRenouv ; la clé contient la date : une année, un rappel. */
export async function rappelsAEnvoyer(maintenant = new Date()): Promise<{ abonnement: string; personne: string; cle: string }[]> {
  const [s, c] = [t.subscriptions, t.billingCustomers];
  const l = await avecSysteme("renouvellements annuels à annoncer", (tx) =>
    tx.select({ id: s.id, personne: c.userId, fin: s.currentPeriodEnd }).from(s).innerJoin(c, eq(c.id, s.customerId)).where(and(eq(s.interval, "an"), eq(s.status, "actif"), isNull(s.cancelAt), isNotNull(c.userId), gt(s.currentPeriodEnd, maintenant), lt(s.currentPeriodEnd, new Date(maintenant.getTime() + RAPPEL_JOURS * JOUR)))),
  );
  return l.map((x) => ({ abonnement: x.id, personne: x.personne!, cle: `renouvellement-${x.id}-${x.fin!.toISOString().slice(0, 10)}` }));
}
