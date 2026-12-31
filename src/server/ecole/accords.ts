import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { melAccord } from "@/ecrans/mel/contenus";
import { adressePage } from "@/server/acces/courriels";
import { signature } from "@/server/courrier/habits";
import { poster } from "@/server/courrier/poster";
import { avecSysteme } from "@/server/db";
import { cadenceCourrier, parPaquets } from "@/server/taches/paquets";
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

type Relance = { nombre: number; envoyer: () => Promise<number> };
/**
 * Un nouveau lien pour chaque demande choisie : l'ancien cesse de marcher. Si l'envoi échoue, l'ancien lien et l'ancienne date reviennent :
 * le parent garde un lien qui marche, et la prochaine relance le reprend.
 */
async function relancer(raison: string, choix: SQL, o: { limite: number; taille: number; pause: number } = { limite: LOT, taille: 10, pause: 0 }): Promise<Relance> {
  const envois = await avecSysteme(raison, async (tx) => {
    const l = (await tx.execute<{ id: string; courriel: string; ancien: string; relance: string | null; expire: string; nom: string | null; ecole: string | null }>(sql`select q.id, (select u.name from users u where u.id = q.requested_by) as nom, (select sc.name from classes k join schools sc on sc.id = k.school_id where k.id = q.class_id) as ecole, q.parent_email as courriel, q.token_hash as ancien, q.last_reminder_at::text as relance, q.expires_at::text as expire ${choix} order by q.sent_at limit ${o.limite} for update of q skip locked`)).rows;
    const prets = l.map((x) => ({ ...x, jeton: nouveauJeton() }));
    for (const x of prets) await tx.execute(sql`update consent_requests set token_hash = ${empreinteJeton(x.jeton)}, last_reminder_at = now(), expires_at = now() + interval '30 days' where id = ${x.id}::uuid`);
    return prets;
  });
  return {
    nombre: envois.length,
    envoyer: async () => {
      let partis = 0;
      await parPaquets(envois, o.taille, async (x) => {
        if (await poster("accordDemande", x.courriel, melAccord({ qui: x.nom ?? x.ecole ?? "Architect", nom: x.nom ?? x.ecole ?? "Architect", ecole: x.nom ? x.ecole : null, signature: signature(), adresse: adressePage("/accord/ouvrir", x.jeton) }), `accord-relance-${empreinteJeton(x.jeton)}`)) partis++;
        else await avecSysteme(raison, (tx) => tx.execute(sql`update consent_requests set token_hash = ${x.ancien}, last_reminder_at = ${x.relance}::timestamptz, expires_at = ${x.expire}::timestamptz where id = ${x.id}::uuid and token_hash = ${empreinteJeton(x.jeton)}`));
      }, o.pause);
      return partis;
    },
  };
}
/** La direction relance toute son école. Pas plus d'une relance tous les trois jours par parent. */
export const relancerParents = (ecole: string): Promise<Relance> => relancer("relance des parents d'une école", enAttente(ecole));

/**
 * Relance de chaque jour, sans que personne ne la demande : une semaine de silence, et au plus trois semaines après la demande.
 * Un parent reçoit donc la demande et deux rappels, jamais plus. Ne pas répondre reste son droit.
 */
export const relancerAccords = (): Promise<Relance> =>
  relancer(
    "relance automatique des accords",
    sql`
    from consent_requests q join students s on s.id = q.student_id and s.erase_by is null
    where q.status = 'envoyee' and q.parent_email is not null and q.expires_at > now()
      and coalesce(q.last_reminder_at, q.sent_at) < now() - interval '7 days' and q.sent_at > now() - interval '21 days'`,
    // Peu à la fois : un lien changé doit partir avant la fin de la route. La tâche repasse chaque heure de la journée.
    { limite: 60, ...cadenceCourrier() },
  );
