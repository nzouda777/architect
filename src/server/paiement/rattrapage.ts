import "server-only";
import { and, eq, gt, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { arreterPourFermeture } from "./abonnement";
import { ecolesARelire, relire } from "./ecoles";
import { noterMessage, traiterMessage } from "./messages";
import { passerelle } from "./passerelle";
import { arreterPourEcole, transmettre } from "./remboursements";
import { synchroniser } from "./synchroniser";

// Ce que Stripe a fait et que l'application n'a pas vu : un message perdu, un traitement coupé, un geste resté à moitié.
// Un client en échec n'arrête pas les autres.

const MINUTE = 60_000;
const JOUR = 86_400_000;
const LOT = 200;

async function chacun<T>(l: readonly T[], faire: (x: T) => Promise<unknown>): Promise<{ faits: number; echecs: number }> {
  const r = { faits: 0, echecs: 0 };
  for (const x of l) {
    try {
      await faire(x);
      r.faits++;
    } catch (e) {
      r.echecs++;
      console.error("Rattrapage des paiements : un cas en échec", e instanceof Error ? e.name : "");
    }
  }
  return r;
}

/** Messages notés mais pas traités, puis messages que Stripe a émis et qui ne sont jamais arrivés. */
async function reprendreMessages(depuis: Date) {
  const p = (await passerelle())!;
  const e = t.stripeEvents;
  const enAttente = await avecSysteme("messages de Stripe à reprendre", (tx) =>
    // Deux minutes : un message tout juste reçu est en train d'être traité. Trente jours : après, Stripe ne le garde plus.
    tx.select({ id: e.id }).from(e).where(and(or(eq(e.status, "echec"), and(eq(e.status, "recu"), lt(e.receivedAt, new Date(Date.now() - 2 * MINUTE)))), gt(e.receivedAt, new Date(Date.now() - 30 * JOUR)))).limit(LOT),
  );
  const repris = await chacun(enAttente, async ({ id }) => {
    const m = await p.lireMessage(id);
    if (m) await traiterMessage(m);
  });
  const emis = await p.messagesDepuis(depuis);
  const recus = new Set(emis.length ? (await avecSysteme("messages de Stripe déjà reçus", (tx) => tx.select({ id: e.id }).from(e).where(inArray(e.id, emis.map((m) => m.id))))).map((x) => x.id) : []);
  const perdus = await chacun(emis.filter((m) => !recus.has(m.id)), async (m) => {
    if (await noterMessage(m)) await traiterMessage(m);
  });
  return { repris: repris.faits, perdus: perdus.faits, echecs: repris.echecs + perdus.echecs };
}

/** Contrôle des écarts : `tous` relit chaque client vivant, sinon seulement ceux dont la date est passée. */
async function relireClients(tous: boolean) {
  const [s, c] = [t.subscriptions, t.billingCustomers];
  let apres = "";
  // Une école qui a ouvert une page de paiement et dont la facture attend encore : son message s'est peut-être perdu.
  const total = await chacun(await ecolesARelire(), (x) => relire(x.stripe));
  for (;;) {
    const l = await avecSysteme("contrôle des abonnements", (tx) =>
      tx
        .selectDistinct({ stripe: sql<string>`${c.stripeCustomerId}` })
        .from(s)
        .innerJoin(c, eq(c.id, s.customerId))
        .where(and(isNotNull(s.stripeSubscriptionId), gt(c.stripeCustomerId, apres), inArray(s.status, ["actif", "echec", "incomplet"]), tous ? undefined : or(lt(s.currentPeriodEnd, new Date()), lt(s.nextRetryAt, new Date()), eq(s.status, "incomplet"))))
        .orderBy(sql`1`)
        .limit(LOT),
    );
    const r = await chacun(l, (x) => synchroniser(x.stripe));
    total.faits += r.faits;
    total.echecs += r.echecs;
    if (l.length < LOT) return total;
    apres = l.at(-1)!.stripe;
  }
}

/** Comptes fermés encore abonnés, et enseignants Pro entrés dans une école sous licence. */
async function finirGestes() {
  const [s, c, u, m, l] = [t.subscriptions, t.billingCustomers, t.users, t.memberships, t.licences];
  const { fermes, ecoles } = await avecSysteme("abonnements à arrêter", async (tx) => ({
    fermes: await tx.selectDistinct({ id: u.id }).from(s).innerJoin(c, eq(c.id, s.customerId)).innerJoin(u, eq(u.id, c.userId)).where(and(inArray(s.status, ["actif", "echec"]), isNotNull(s.stripeSubscriptionId), or(eq(u.status, "ferme"), isNotNull(u.eraseBy)))).limit(LOT),
    ecoles: await tx
      .selectDistinct({ id: c.userId })
      .from(s)
      .innerJoin(c, eq(c.id, s.customerId))
      .innerJoin(m, and(eq(m.userId, c.userId), eq(m.role, "enseignant"), eq(m.status, "actif")))
      .innerJoin(l, and(eq(l.schoolId, m.schoolId), eq(l.status, "active")))
      // Entré après s'être abonné : c'est le cas promis par l'écran. Une école qui achète plus tard n'arrête rien toute seule.
      .where(and(eq(s.plan, "pro"), eq(s.status, "actif"), isNotNull(s.stripeSubscriptionId), sql`${m.createdAt} > ${s.createdAt} and ${l.startsOn} <= current_date and ${l.endsOn} >= current_date`))
      .limit(LOT),
  }));
  const a = await chacun(fermes, (x) => arreterPourFermeture(x.id));
  const b = await chacun(ecoles, (x) => arreterPourEcole(x.id!));
  const attente = await avecSysteme("remboursements à transmettre", (tx) => tx.select({ id: t.refunds.id }).from(t.refunds).where(and(eq(t.refunds.status, "transmis"), isNull(t.refunds.stripeRefundId), lt(t.refunds.handledAt, new Date(Date.now() - MINUTE)))).limit(LOT));
  const d = await chacun(attente, (x) => transmettre(x.id));
  return { arrets: a.faits + b.faits, remboursements: d.faits, echecs: a.echecs + b.echecs + d.echecs };
}

/** Toutes les dix minutes. */
export async function rattraper() {
  if (!(await passerelle())) return { repris: 0, perdus: 0, relus: 0, arrets: 0, remboursements: 0, echecs: 0 };
  const m = await reprendreMessages(new Date(Date.now() - 6 * 3_600_000));
  const c = await relireClients(false);
  const g = await finirGestes();
  return { repris: m.repris, perdus: m.perdus, relus: c.faits, arrets: g.arrets, remboursements: g.remboursements, echecs: m.echecs + c.echecs + g.echecs };
}
/** Chaque nuit : trois jours de messages, et tous les abonnés un par un. */
export async function controler() {
  if (!(await passerelle())) return { repris: 0, perdus: 0, relus: 0, echecs: 0, rappels: 0 };
  const m = await reprendreMessages(new Date(Date.now() - 3 * JOUR));
  const c = await relireClients(true);
  return { repris: m.repris, perdus: m.perdus, relus: c.faits, echecs: m.echecs + c.echecs, rappels: (await rappelsAEnvoyer()).length };
}

/** Rappel avant un renouvellement annuel : trente jours avant, une seule fois par période. */
export const RAPPEL_JOURS = 30;
/** Les abonnements à prévenir. Le courriel « renouvellement » (MelRenouv) n'existe pas encore : la tâche les compte, sans rien envoyer. */
export async function rappelsAEnvoyer(maintenant = new Date()): Promise<{ abonnement: string; personne: string; cle: string }[]> {
  const [s, c] = [t.subscriptions, t.billingCustomers];
  const l = await avecSysteme("renouvellements annuels à annoncer", (tx) =>
    tx.select({ id: s.id, personne: c.userId, fin: s.currentPeriodEnd }).from(s).innerJoin(c, eq(c.id, s.customerId)).where(and(eq(s.interval, "an"), eq(s.status, "actif"), isNull(s.cancelAt), isNotNull(c.userId), gt(s.currentPeriodEnd, maintenant), lt(s.currentPeriodEnd, new Date(maintenant.getTime() + RAPPEL_JOURS * JOUR)))),
  );
  return l.map((x) => ({ abonnement: x.id, personne: x.personne!, cle: `renouvellement-${x.id}-${x.fin!.toISOString().slice(0, 10)}` }));
}
