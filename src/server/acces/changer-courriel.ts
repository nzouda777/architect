import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { baseAuth, t, type Tx } from "@/server/db";
import { verifierCourriel, type RefusCourriel } from "@/server/securite/courriel";
import { empreinteJeton, estJeton, nouveauJeton } from "@/server/securite/empreintes";
import { limiter } from "@/server/securite/limiter";
import { fermerAutres } from "./appareils";
import type { QuiAdulte } from "./cadre";
import { adressePage, ecrire } from "./courriels";

// Changer le courriel de connexion, pareil dans les trois espaces adultes.
const MINUTES = 15;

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
  return { etat: "confirmer", adresse: courriel, finir: async () => void (await ecrire("changerCourriel", courriel, { adresse: adressePage(`/${qui.espace}/compte/courriel`, jeton), minutes: MINUTES })) };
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
