import "server-only";
import { and, count, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { jourIso } from "@/i18n/dates-prof";
import type { Offre, Rythme } from "@/ecrans/pay/prix";
import { t, type Tx } from "@/server/db";

// La seule fonction qui dit ce qu'un compte a le droit de faire. Elle lit la base, que seuls un message signé
// ou une relecture chez Stripe peuvent changer (`synchroniser.ts`). Le navigateur n'y change rien.

/** Après un paiement refusé, l'accès reste ouvert quatorze jours. */
export const GRACE_JOURS = 14;

export interface AbonnementOuvert {
  id: string;
  offre: Offre;
  rythme: Rythme;
  cents: number;
  province: string;
  debut: Date | null;
  fin: Date | null;
  arret: Date | null;
  echec: { jusquAu: Date; prochainEssai: Date | null } | null;
}
export interface Droits {
  /** Ce qui ouvre l'offre complète d'un enseignant. L'abonnement personnel passe avant la licence de l'école. */
  enseignant: "pro" | "ecole" | "gratuite";
  famille: "famille" | "gratuite";
  pro: AbonnementOuvert | null;
  abonnementFamille: AbonnementOuvert | null;
}

export async function droits(tx: Tx, compte: { userId: string }, maintenant: Date): Promise<Droits> {
  const [s, c, l] = [t.subscriptions, t.billingCustomers, t.licences];
  const ouverts = await tx
    .select({ id: s.id, offre: s.plan, rythme: s.interval, cents: s.priceCents, province: c.province, debut: s.currentPeriodStart, fin: s.currentPeriodEnd, arret: s.cancelAt, statut: s.status, grace: s.graceUntil, essai: s.nextRetryAt })
    .from(s)
    .innerJoin(c, eq(c.id, s.customerId))
    .where(
      and(
        eq(c.userId, compte.userId),
        inArray(s.plan, ["pro", "famille"]),
        isNull(s.endedAt),
        // Un arrêt prévu tient sa date, même si le message de fin se perd.
        or(isNull(s.cancelAt), gt(s.cancelAt, maintenant)),
        or(eq(s.status, "actif"), and(eq(s.status, "echec"), gt(s.graceUntil, maintenant))),
      ),
    )
    .orderBy(desc(s.createdAt));
  const lire = (offre: Offre): AbonnementOuvert | null => {
    const a = ouverts.find((x) => x.offre === offre);
    return a ? { id: a.id, offre, rythme: a.rythme, cents: a.cents, province: a.province, debut: a.debut, fin: a.fin, arret: a.arret, echec: a.statut === "echec" && a.grace ? { jusquAu: a.grace, prochainEssai: a.essai } : null } : null;
  };
  const [pro, abonnementFamille] = [lire("pro"), lire("famille")];
  const jour = jourIso(maintenant);
  const [ecole] = pro
    ? []
    : await tx
        .select({ n: count() })
        .from(l)
        .where(and(eq(l.status, "active"), sql`${l.startsOn} <= ${jour} and ${l.endsOn} >= ${jour}`, sql`${l.schoolId} in (select m.school_id from ${t.memberships} m where m.user_id = ${compte.userId} and m.status = 'actif')`));
  return { enseignant: pro ? "pro" : ecole?.n ? "ecole" : "gratuite", famille: abonnementFamille ? "famille" : "gratuite", pro, abonnementFamille };
}
