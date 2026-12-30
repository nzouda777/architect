import "server-only";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { ecrireJour } from "@/i18n/dates-prof";
import type { CompteVue, OffreVue } from "@/ecrans/prof-b/PrfCompte/PrfCompte";
import { calculerTaxes, ecrireCents, PROVINCES_CODES, type Province } from "@/ecrans/site/licence";
import { fermerAutres, lireAppareils } from "@/server/acces/appareils";
import type { QuiAdulte } from "@/server/acces/cadre";
import { adressePage, ecrire } from "@/server/acces/courriels";
import { baseAuth, t, type Tx } from "@/server/db";
import { verifierCourriel, type RefusCourriel } from "@/server/securite/courriel";
import { empreinteJeton, estJeton, nouveauJeton } from "@/server/securite/empreintes";
import { limiter } from "@/server/securite/limiter";
import { EXPORTS_GRATUITS, lireOffre, type Offre } from "./offre";

const MINUTES = 15;
export const CHEMIN_COURRIEL = "/enseignant/compte/courriel";
const estProvince = (p: string | null): p is Province => p !== null && (PROVINCES_CODES as string[]).includes(p);

function offreVue(o: Offre): OffreVue {
  const a = o.abonnement;
  if (!a) return o.genre === "ecole" ? { genre: "ecole" } : { genre: "gratuite", jeux: o.jeux.max, exports: EXPORTS_GRATUITS };
  if (a.echec) return { genre: "echec" };
  if (a.arret) return { genre: "fin", date: ecrireJour(a.arret) };
  if (!a.fin) return { genre: "echec" };
  return { genre: a.interval, montant: ecrireCents(a.cents + (estProvince(a.province) ? calculerTaxes(a.cents, a.province) : 0)), date: ecrireJour(a.fin) };
}

export async function lireCompte(tx: Tx, qui: QuiAdulte, maintenant: Date): Promise<CompteVue> {
  const [u] = await tx.select({ nom: t.users.name, affiche: t.users.displayName, langue: t.users.locale }).from(t.users).where(eq(t.users.id, qui.userId));
  const [r] = await tx.select({ avis: t.userSettings.emailPreferences }).from(t.userSettings).where(eq(t.userSettings.userId, qui.userId));
  const relies = new Set((await tx.select({ p: t.integrations.provider }).from(t.integrations).where(and(eq(t.integrations.userId, qui.userId), inArray(t.integrations.provider, ["google_drive", "canva"])))).map((x) => x.p));
  const offre = await lireOffre(tx, qui, maintenant);
  return {
    nom: u?.affiche ?? u?.nom ?? qui.nom,
    courriel: qui.courriel,
    langue: u?.langue ?? "fr-CA",
    // Un message de parent prévient par défaut ; le résumé du lundi se demande.
    avis: { message: r?.avis.message ?? true, jeu_ia: r?.avis.jeu_ia ?? true, resume_lundi: r?.avis.resume_lundi ?? false },
    offre: offreVue(offre),
    utilise: { jeux: offre.jeux.utilises, max: offre.jeux.max },
    drive: relies.has("google_drive"),
    canva: relies.has("canva"),
    peutRelier: false,
    appareils: (await lireAppareils(tx, qui)).sessions.length,
  };
}

export async function garderAvis(tx: Tx, qui: Pick<QuiAdulte, "userId">, avis: string, actif: boolean): Promise<void> {
  const s = t.userSettings;
  await tx.insert(s).values({ userId: qui.userId, emailPreferences: { [avis]: actif } }).onConflictDoUpdate({ target: s.userId, set: { emailPreferences: sql`${s.emailPreferences} || ${JSON.stringify({ [avis]: actif })}::jsonb`, updatedAt: new Date() } });
}

// ---------------------------------------------------------------- Changer d'adresse

export type DemandeCourriel = { etat: "confirmer"; adresse: string; finir: () => Promise<void> } | { etat: "refus"; raison: RefusCourriel | "trop" };
const cle = (jeton: string) => `changer-courriel:${empreinteJeton(jeton)}`;

/**
 * L'adresse ne change qu'après l'ouverture d'un lien reçu à la nouvelle adresse, dans le même compte.
 * Si un autre compte l'utilise déjà, la réponse est pareille : seule la boîte de courriel l'apprend.
 */
export async function demanderChangement(qui: QuiAdulte, voulu: string): Promise<DemandeCourriel> {
  const verdict = await verifierCourriel(voulu);
  if (!verdict.accepte) return { etat: "refus", raison: verdict.raison };
  const l = await limiter("accord.demande", { compte: `courriel:${qui.userId}`, courriel: `courriel:${verdict.courriel}` });
  if (!l.autorise) return { etat: "refus", raison: "trop" };
  const jeton = nouveauJeton();
  const { courriel } = verdict;
  await baseAuth()
    .insert(t.verifications)
    .values({ identifier: cle(jeton), value: JSON.stringify({ compte: qui.userId, courriel, canonique: verdict.canonique }), expiresAt: new Date(Date.now() + MINUTES * 60_000) });
  return { etat: "confirmer", adresse: courriel, finir: async () => void (await ecrire("changerCourriel", courriel, { adresse: adressePage(CHEMIN_COURRIEL, jeton), minutes: MINUTES })) };
}

const codeSql = (e: unknown): unknown => (e && typeof e === "object" ? ("code" in e && typeof e.code === "string" ? e.code : "cause" in e ? codeSql(e.cause) : null) : null);

export type Confirmation = { etat: "fait"; adresse: string } | { etat: "mort" } | { etat: "prise" };
export async function confirmerChangement(tx: Tx, qui: QuiAdulte, jeton: string): Promise<Confirmation> {
  if (!estJeton(jeton)) return { etat: "mort" };
  try {
    const r = await baseAuth().transaction(async (a): Promise<Confirmation> => {
      const v = t.verifications;
      // Le lien et le compte vont ensemble : ouvert dans un autre compte, il ne marche pas, et il reste bon pour le bon.
      const [note] = await a.delete(v).where(and(eq(v.identifier, cle(jeton)), gt(v.expiresAt, sql`now()`), sql`${v.value}::jsonb ->> 'compte' = ${qui.userId}`)).returning({ valeur: v.value });
      if (!note) return { etat: "mort" };
      const { courriel, canonique } = JSON.parse(note.valeur) as { courriel: string; canonique: string };
      await a.update(t.users).set({ email: courriel, emailCanonical: canonique, emailVerified: true, updatedAt: new Date() }).where(eq(t.users.id, qui.userId));
      return { etat: "fait", adresse: courriel };
    });
    // Les autres appareils se reconnectent, avec la nouvelle adresse.
    if (r.etat === "fait") await fermerAutres(tx, qui);
    return r;
  } catch (e) {
    if (codeSql(e) === "23505") return { etat: "prise" };
    throw e;
  }
}
export const prevenirAncienne = (ancienne: string) => async (): Promise<void> => void (await ecrire("courrielChange", ancienne, { adresse: adressePage("/contact") }));
