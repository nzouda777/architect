import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import { avecSysteme, t, type Tx } from "@/server/db";
import { attendre, cadenceCourrier } from "@/server/taches/paquets";

// La file des courriels envoyés par une tâche. `email_log` garde le gabarit, la personne et l'objet visé, jamais l'adresse ni le texte :
// l'adresse se lit à l'envoi, et le texte se fabrique à ce moment-là. La clé empêche un second envoi.

export interface AEnvoyer {
  gabarit: string;
  /** `null` : un destinataire sans compte, comme la comptabilité d'une école. Son gabarit passe alors `sansCompte` à `viderFile`. */
  personne: string | null;
  /** L'objet du courriel : un bilan, une facture. */
  objet?: string;
  /** Même clé, même courriel. */
  cle: string;
}
/** Met en file, dans la même transaction que ce qui le justifie. Rend le nombre de courriels nouveaux. */
export async function mettreEnFile(tx: Tx, l: readonly AEnvoyer[]): Promise<number> {
  let n = 0;
  for (let i = 0; i < l.length; i += 500) {
    const r = await tx.insert(t.emailLog).values(l.slice(i, i + 500).map((x) => ({ template: x.gabarit, userId: x.personne, targetId: x.objet ?? null, dedupeKey: x.cle }))).onConflictDoNothing({ target: t.emailLog.dedupeKey }).returning({ id: t.emailLog.id });
    n += r.length;
  }
  return n;
}

export interface EnFile {
  id: string;
  /** Vides avec `sansCompte` : l'adresse se lit alors avec l'objet. */
  personne: string;
  courriel: string;
  objet: string | null;
  cle: string;
}
/** Vrai : parti. Faux : on réessaie au prochain passage. `null` : il n'a plus de raison de partir. */
export type Envoyeur = (c: EnFile) => Promise<boolean | null>;
const ESSAIS = 5;
/** La route est coupée à soixante secondes : on s'arrête avant, et le passage suivant continue. */
const DUREE_MS = 40_000;

/**
 * Envoie ce qui attend pour un gabarit. Deux passages en même temps ne prennent pas les mêmes lignes.
 * Une ligne prise et jamais finie repart après dix minutes : la clé donnée au service d'envoi évite alors un double.
 */
export async function viderFile(gabarit: string, envoyer: Envoyeur, o: { duree?: number; sansCompte?: boolean } = {}): Promise<{ envoyes: number; echecs: number }> {
  const e = t.emailLog;
  const bilan = { envoyes: 0, echecs: 0 };
  const { taille, pause } = cadenceCourrier();
  const arret = performance.now() + (o.duree ?? DUREE_MS);
  const vus = new Set<string>();
  while (performance.now() < arret) {
    const debut = performance.now();
    const pris = await avecSysteme("envoi de courriels en file", async (tx) => {
      const l = await tx.execute<{ id: string; personne: string | null; courriel: string | null; objet: string | null; cle: string }>(sql`
        update email_log e set tries = e.tries + 1, sent_at = now() from (
          select x.id, u.id as personne, u.email from email_log x left join users u on u.id = x.user_id and u.status = 'actif'
          where x.template = ${gabarit} and x.status = 'a_envoyer' and x.tries < ${ESSAIS} and (x.sent_at is null or x.sent_at < now() - interval '10 minutes')
          order by x.created_at, x.id limit ${taille} for update of x skip locked) f
        where e.id = f.id returning e.id, f.personne, f.email as courriel, e.target_id as objet, e.dedupe_key as cle`);
      return l.rows;
    });
    const nouveaux = pris.filter((x) => !vus.has(x.id));
    if (!nouveaux.length) break;
    const finis = await Promise.all(
      nouveaux.map(async (x) => {
        vus.add(x.id);
        // Compte fermé ou effacé depuis : rien à envoyer.
        const r = o.sansCompte || (x.personne && x.courriel) ? await envoyer({ id: x.id, personne: x.personne ?? "", courriel: x.courriel ?? "", objet: x.objet, cle: x.cle }).catch(() => false) : null;
        return { id: x.id, r };
      }),
    );
    await avecSysteme("envoi de courriels en file", async (tx) => {
      const [partis, sansObjet, rates] = [true, null, false].map((v) => finis.filter((x) => x.r === v).map((x) => x.id)) as [string[], string[], string[]];
      if (partis.length) await tx.update(e).set({ status: "envoye", sentAt: sql`now()` }).where(inArray(e.id, partis));
      if (sansObjet.length) await tx.delete(e).where(inArray(e.id, sansObjet));
      for (const id of rates) await tx.update(e).set({ status: sql`case when ${e.tries} >= ${ESSAIS} then 'echec' else 'a_envoyer' end`, sentAt: sql`case when ${e.tries} >= ${ESSAIS} then null else now() end` }).where(eq(e.id, id));
    });
    bilan.envoyes += finis.filter((x) => x.r === true).length;
    bilan.echecs += finis.filter((x) => x.r === false).length;
    await attendre(pause - (performance.now() - debut));
  }
  return bilan;
}
