import "server-only";
import { sql } from "drizzle-orm";
import { adressePage, ecrire } from "@/server/acces/courriels";
import { avecSysteme } from "@/server/db";
import { empreinteJeton, nouveauJeton } from "@/server/securite/empreintes";

// Relancer les parents qui n'ont pas répondu. La direction ne voit ni leur nom, ni leur courriel, ni celui de l'enfant : seulement un nombre.

const ENTRE_DEUX = "3 days";
const LOT = 200;
const enAttente = (ecole: string) => sql`
  from consent_requests q
  where q.status = 'envoyee' and q.parent_email is not null and coalesce(q.last_reminder_at, q.sent_at) < now() - ${ENTRE_DEUX}::interval
    and exists (select 1 from enrollments e join classes c on c.id = e.class_id join students s on s.id = e.student_id
      where e.student_id = q.student_id and e.left_at is null and s.erase_by is null and c.school_id = ${ecole}::uuid and c.archived_at is null)`;

export const compterRelances = async (ecole: string): Promise<number> => (await avecSysteme("nombre de parents à relancer", (tx) => tx.execute<{ n: number }>(sql`select count(*)::int as n ${enAttente(ecole)}`))).rows[0]!.n;

/** Un nouveau lien pour chaque parent : l'ancien cesse de marcher. Pas plus d'une relance tous les trois jours. */
export async function relancerParents(ecole: string): Promise<{ nombre: number; envoyer: () => Promise<void> }> {
  const envois = await avecSysteme("relance des parents d'une école", async (tx) => {
    const l = (await tx.execute<{ id: string; courriel: string }>(sql`select q.id, q.parent_email as courriel ${enAttente(ecole)} order by q.sent_at limit ${LOT} for update of q skip locked`)).rows;
    const prets = l.map((x) => ({ ...x, jeton: nouveauJeton() }));
    for (const x of prets) await tx.execute(sql`update consent_requests set token_hash = ${empreinteJeton(x.jeton)}, last_reminder_at = now(), expires_at = now() + interval '30 days' where id = ${x.id}::uuid`);
    return prets;
  });
  return {
    nombre: envois.length,
    // Par dix : le service d'envoi limite le nombre de courriels par seconde.
    envoyer: async () => {
      for (let i = 0; i < envois.length; i += 10) await Promise.all(envois.slice(i, i + 10).map((x) => ecrire("accordDemande", x.courriel, { adresse: adressePage("/accord/ouvrir", x.jeton) }, `accord-relance-${empreinteJeton(x.jeton)}`)));
    },
  };
}
