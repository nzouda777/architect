import "server-only";
import { sql } from "drizzle-orm";
import { avecSysteme, baseAuth, t } from "@/server/db";
import type { GENRES_ALERTE } from "@/server/db/schema";
import { envoyer } from "@/server/courrier";
import { reglages } from "./env";
import type { Reseau } from "./reseau";

export type GenreAlerte = (typeof GENRES_ALERTE)[number];
export const SEUILS_ALERTE = { comptesParReseau: 10, echecsParCompte: 20, domainesTemporaires: 50, refus403: 100, blocageAutomatique: 25 } as const;

const TITRES: Record<GenreAlerte, string> = {
  reseau_plusieurs_comptes: "Beaucoup de comptes essayés depuis un réseau",
  compte_echecs: "Beaucoup d'échecs sur un compte",
  admin_nouveau_pays: "Connexion à l'administration depuis un nouveau pays",
  domaines_temporaires: "Beaucoup d'adresses temporaires refusées",
  pic_403: "Pic d'accès refusés",
  incident: "Incident à vérifier",
};

/** Écrit une alerte et prévient l'équipe. Une même alerte ne revient pas avant une heure. Rien de personnel dans le courriel. */
export async function alerter(a: { genre: GenreAlerte; reseau?: Pick<Reseau, "cle" | "prefixe">; details: Record<string, string | number> }): Promise<boolean> {
  const cle = a.reseau?.cle ?? String(a.details.sujet ?? "");
  const nouvelle = await avecSysteme("alerte de securite", async (tx) => {
    // Verrou le temps de la transaction : deux requêtes en même temps n'écrivent qu'une alerte.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`alerte:${a.genre}:${cle}`}, 0))`);
    const deja = await tx.execute(sql`select 1 from security_alerts where kind = ${a.genre} and coalesce(network_hmac, details->>'sujet', '') = ${cle} and created_at > now() - interval '1 hour' limit 1`);
    if (deja.rows.length) return false;
    await tx.insert(t.securityAlerts).values({ kind: a.genre, networkHmac: a.reseau?.cle, networkPrefix: a.reseau?.prefixe, details: a.details });
    return true;
  });
  if (!nouvelle) return false;
  const equipe = await baseAuth().execute<{ courriel: string }>(sql`select courriel from connexion.courriels_administration()`);
  const envois = await Promise.allSettled(
    equipe.rows.map((p) => envoyer({ a: p.courriel, sujet: `Architect : ${TITRES[a.genre]}`, texte: `${TITRES[a.genre]}.\n\nOuvrez les tentatives de connexion :\n${reglages().APP_URL}/admin/journal/connexions\n` })),
  );
  if (envois.some((e) => e.status === "rejected")) console.error("Alerte : un courriel à l'équipe n'est pas parti");
  return true;
}

const compte = async (requete: ReturnType<typeof sql>): Promise<number> => (await avecSysteme("surveillance des connexions", (tx) => tx.execute<{ n: number }>(requete))).rows[0]?.n ?? 0;

/** Regarde si l'essai qui vient d'être écrit dépasse un seuil. */
export async function surveiller(e: { reason: string; outcome: string; reseau: Reseau; userId?: string | null; emailHmac?: string | null; espace: string }): Promise<void> {
  if (e.outcome === "reussi") {
    if (e.espace !== "admin" || !e.userId || !e.reseau.pays) return;
    const dejaVu = await compte(sql`select count(*)::int as n from auth_events where user_id = ${e.userId} and space = 'admin' and outcome = 'reussi' and country = ${e.reseau.pays} and created_at < now() - interval '5 seconds'`);
    if (dejaVu === 0) await alerter({ genre: "admin_nouveau_pays", reseau: e.reseau, details: { sujet: e.userId, pays: e.reseau.pays } });
    return;
  }
  if (e.outcome === "info") return;
  if (e.reason === "domaine_refuse") {
    const n = await compte(sql`select count(*)::int as n from auth_events where reason = 'domaine_refuse' and created_at > now() - interval '1 hour'`);
    if (n > SEUILS_ALERTE.domainesTemporaires) await alerter({ genre: "domaines_temporaires", details: { sujet: "domaines", refus: n } });
  }
  const comptes = await compte(sql`select count(distinct coalesce(email_hmac, user_id::text, student_id::text))::int as n from auth_events where network_hmac = ${e.reseau.cle} and outcome in ('echec', 'bloque') and created_at > now() - interval '5 minutes'`);
  if (comptes >= SEUILS_ALERTE.comptesParReseau) {
    const essais = await compte(sql`select count(*)::int as n from auth_events where network_hmac = ${e.reseau.cle} and outcome in ('echec', 'bloque') and created_at > now() - interval '5 minutes'`);
    await alerter({ genre: "reseau_plusieurs_comptes", reseau: e.reseau, details: { essais, comptes, minutes: 5 } });
    if (comptes >= SEUILS_ALERTE.blocageAutomatique) await bloquerSeul(e.reseau);
  }
  const cible = e.userId ? sql`user_id = ${e.userId}` : e.emailHmac ? sql`email_hmac = ${e.emailHmac}` : null;
  if (cible) {
    const n = await compte(sql`select count(*)::int as n from auth_events where ${cible} and outcome in ('echec', 'bloque') and created_at > now() - interval '1 hour'`);
    if (n >= SEUILS_ALERTE.echecsParCompte) await alerter({ genre: "compte_echecs", details: { sujet: e.userId ?? e.emailHmac ?? "", echecs: n } });
  }
}

/** Blocage automatique d'une heure, réservé aux réseaux d'où aucun élève n'est entré depuis 30 jours : ce ne sont pas des écoles. */
async function bloquerSeul(reseau: Reseau): Promise<void> {
  if (reseau.prefixe === "inconnu") return;
  await avecSysteme("blocage automatique d'un reseau", (tx) =>
    tx.execute(sql`insert into network_blocks (network_hmac, network_prefix, reason, ends_at)
      select ${reseau.cle}, ${reseau.prefixe}, 'automatique', now() + interval '1 hour'
      where not exists (select 1 from trusted_networks where network_hmac = ${reseau.cle})
        and not exists (select 1 from network_blocks where network_hmac = ${reseau.cle} and lifted_at is null and ends_at > now())
        and not exists (select 1 from auth_events where network_hmac = ${reseau.cle} and space = 'eleve' and outcome = 'reussi' and created_at > now() - interval '30 days')`),
  );
}

/** Un accès refusé (403). Compté par minute pour toute l'application ; le pic prévient l'équipe. */
export async function noterRefus(): Promise<void> {
  const r = await baseAuth().execute<{ reste: number; autorise: boolean }>(sql`select autorise, reste from app.compter_essai('surveillance.403', 'global', ${SEUILS_ALERTE.refus403}, interval '5 minutes', interval '5 minutes', interval '5 minutes')`);
  if (r.rows[0]?.autorise === false) await alerter({ genre: "pic_403", details: { sujet: "403", refus: SEUILS_ALERTE.refus403, minutes: 5 } });
}
