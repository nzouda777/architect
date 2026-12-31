import "server-only";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { avecSysteme, t } from "@/server/db";
import { decalerJour, momentLocal } from "@/server/temps-de-jeu";

// Les chiffres de l'administration, une fois par jour, pour la journée qui vient de finir à Toronto. Des comptes, jamais une personne.
// Un chiffre qu'on ne peut pas calculer n'a pas de ligne : l'écran dit « pas encore mesuré », il n'invente rien.
// `ia_lignes_gardees_pourcent` n'est pas mesuré ici : AdminIAReglages le calcule sur les jeux validés (`src/server/ia/administration.ts`).

export const MESURES = [
  "eleves_actifs_7j", "enseignants_actifs_7j", "ecoles_abonnees", "revenu_mensuel_cents", "eleves", "eleves_accord_pourcent", "enseignants", "parents",
  "familles_abonnees", "revenu_familles_cents", "revenu_pro_cents", "revenu_ecoles_cents", "classes_ouvertes", "eleves_par_classe", "licences_a_renouveler", "paiements_en_echec",
  "jeux_architect", "jeux_architect_ajoutes_mois", "jeux_enseignants", "jeux_enseignants_ia_pourcent", "relecture_delai_jours", "tournois_participants",
  "ia_jeux_mois", "ia_secondes_par_jeu", "ia_publies_pourcent", "ia_budget_pourcent", "incidents_ouverts_90j", "parcours", "jeux_crees", "parties_terminees_pourcent",
] as const;
/** Une nuit manquée se rattrape : la courbe des parties se recalcule sur sept jours. */
const RATTRAPAGE = 7;

/** Tout ce qui dure s'arrête à la fin du jour mesuré, à l'heure de Toronto. Un état (comptes, licences) se lit au moment du passage, quelques heures après. */
const calcul = (jour: string) => sql`
  with b as materialized (
    select ${jour}::date as j, (${jour}::date - 6)::timestamp at time zone 'America/Toronto' as semaine, (${jour}::date - 29)::timestamp at time zone 'America/Toronto' as trente,
      (${jour}::date - 89)::timestamp at time zone 'America/Toronto' as trimestre, date_trunc('month', ${jour}::date::timestamp) at time zone 'America/Toronto' as mois, (${jour}::date + 1)::timestamp at time zone 'America/Toronto' as fin
  ), profs as materialized (
    select u.id, u.created_at, u.last_seen_at from users u where u.status = 'actif' and ('enseignant' = any(u.spaces) or exists (select 1 from memberships m where m.user_id = u.id and m.role = 'enseignant' and m.status = 'actif'))
  ), abos as materialized (
    select s.plan, s.status, case s.interval when 'an' then s.price_cents / 12.0 else s.price_cents end as par_mois from subscriptions s where s.status in ('actif', 'echec')
  ), lic as materialized (
    select l.school_id, l.price_per_seat_cents > 0 as payee, l.seats * l.price_per_seat_cents / 12.0 as par_mois, l.ends_on, c.province from licences l join schools c on c.id = l.school_id, b where l.status = 'active' and l.starts_on <= b.j and l.ends_on >= b.j
  ), ouvertes as materialized (
    select c.id, (select count(*) from enrollments e where e.class_id = c.id and e.left_at is null) as n from classes c where c.archived_at is null and c.kind = 'classe'
  ), jeux as materialized (
    select g.template_slug, g.owner_id, g.origin, g.created_at from games g where g.deleted_at is null and g.status <> 'retire'
  ), ia as materialized (
    select i.status, i.started_at, i.finished_at from ai_jobs i, b where i.kind = 'proposition' and i.created_at >= b.mois and i.created_at < b.fin
  ), nouveaux as materialized (
    select p.id, p.created_at from profs p, b where p.created_at >= b.trimestre and p.created_at < b.fin
  ), m (metric, dimension, value) as (
    select 'eleves_actifs_7j', '', (select count(*) from (select a.student_id from attempts a, b where a.started_at >= b.semaine and a.started_at < b.fin union select p.student_id from play_time p, b where p.day between b.j - 6 and b.j) x)::numeric
    union all select 'enseignants_actifs_7j', '', (select count(*) from profs p, b where p.last_seen_at >= b.semaine)
    union all select 'ecoles_abonnees', '', (select count(distinct school_id) from lic where payee)
    union all select 'ecoles_abonnees', province, count(distinct school_id) from lic where payee group by province
    union all select 'familles_abonnees', '', (select count(*) from abos where plan = 'famille' and status = 'actif')
    union all select 'revenu_familles_cents', '', (select round(coalesce(sum(par_mois), 0)) from abos where plan = 'famille' and status = 'actif')
    union all select 'revenu_pro_cents', '', (select round(coalesce(sum(par_mois), 0)) from abos where plan = 'pro' and status = 'actif')
    union all select 'revenu_ecoles_cents', '', (select round(coalesce(sum(par_mois), 0)) from lic)
    union all select 'revenu_mensuel_cents', '', (select round(coalesce(sum(par_mois), 0)) from (select par_mois from abos where status = 'actif' union all select par_mois from lic) x)
    union all select 'eleves', '', (select count(*) from students where erase_by is null)
    union all select 'eleves_accord_pourcent', '', (select round(100.0 * count(*) filter (where d.granted) / nullif(count(*), 0)) from students s left join lateral (select c.granted from consents c where c.student_id = s.id and c.scope = 'compte' order by c.signed_at desc, c.id desc limit 1) d on true where s.erase_by is null)
    union all select 'enseignants', '', (select count(*) from profs)
    union all select 'parents', '', (select count(distinct g.user_id) from guardianships g join users u on u.id = g.user_id and u.status = 'actif')
    union all select 'classes_ouvertes', '', (select count(*) from ouvertes)
    union all select 'eleves_par_classe', '', (select round(avg(n)) from ouvertes where n > 0)
    union all select 'licences_a_renouveler', '', (select count(*) from lic x, b where x.ends_on <= b.j + 30 and not exists (select 1 from licences s where s.school_id = x.school_id and s.status = 'active' and s.starts_on > x.ends_on))
    union all select 'paiements_en_echec', '', (select count(*) from abos where status = 'echec')
    union all select 'jeux_architect', '', (select count(*) from jeux where owner_id is null)
    union all select 'jeux_architect_ajoutes_mois', '', (select count(*) from jeux, b where owner_id is null and created_at >= b.mois and created_at < b.fin)
    union all select 'jeux_enseignants', '', (select count(*) from jeux where owner_id is not null)
    union all select 'jeux_enseignants_ia_pourcent', '', (select round(100.0 * count(*) filter (where origin = 'ia') / nullif(count(*), 0)) from jeux where owner_id is not null)
    union all select 'relecture_delai_jours', '', (select round(avg(extract(epoch from l.published_at - l.submitted_at)) / 86400, 1) from library_items l, b where l.published_at >= b.trente and l.published_at < b.fin)
    union all select 'tournois_participants', '', (select count(distinct e.student_id) from tournament_entries e join leagues l on l.id = e.league_id join tournaments x on x.id = l.tournament_id where x.status = 'ouvert' and x.class_id is null)
    union all select 'ia_jeux_mois', '', (select count(*) from ia where status in ('pret', 'valide', 'abandonne'))
    union all select 'ia_secondes_par_jeu', '', (select round(avg(extract(epoch from finished_at - started_at))) from ia where status in ('pret', 'valide', 'abandonne') and finished_at > started_at)
    union all select 'ia_publies_pourcent', '', (select round(100.0 * count(*) filter (where status = 'valide') / nullif(count(*) filter (where status in ('valide', 'abandonne')), 0)) from ia)
    -- Coûts en millièmes de cent, budget en cents. Sans réglage : 50 $ (BUDGET_DEFAUT_CENTS, src/server/ia/budget.ts).
    union all select 'ia_budget_pourcent', '', (select floor(coalesce(sum(u.cost_millicents), 0) / nullif(10.0 * coalesce((select (p.value #>> '{}')::numeric from platform_settings p where p.key = 'ia.budget_cents' and jsonb_typeof(p.value) = 'number'), 5000), 0)) from b left join ai_usage u on u.created_at >= b.mois and u.created_at < b.fin)
    union all select 'incidents_ouverts_90j', '', (select count(*) from service_incidents i, b where i.started_at >= b.trimestre and i.resolved_at is null)
    -- Du premier essai à l'abonnement : les comptes d'enseignants créés depuis 90 jours, et jusqu'où ils sont allés.
    union all select 'parcours', 'compte_cree', (select count(*) from nouveaux)
    union all select 'parcours', 'classe_creee', (select count(*) from nouveaux n where exists (select 1 from class_teachers ct where ct.user_id = n.id))
    union all select 'parcours', 'premier_jeu', (select count(*) from nouveaux n where exists (select 1 from assignments d where d.created_by = n.id and d.status <> 'brouillon'))
    union all select 'parcours', 'classe_active_30j', (select count(*) from nouveaux n, b where exists (select 1 from class_teachers ct join attempts a on a.class_id = ct.class_id where ct.user_id = n.id and a.started_at >= n.created_at + interval '30 days' and a.started_at < b.fin))
    union all select 'parcours', 'abonnement', (select count(*) from nouveaux n where exists (select 1 from billing_customers k join subscriptions s on s.customer_id = k.id and s.status in ('actif', 'echec') where k.user_id = n.id)
      or exists (select 1 from memberships mb join lic on lic.school_id = mb.school_id where mb.user_id = n.id and mb.status = 'actif'))
    union all select 'jeux_crees', template_slug, count(*) from jeux group by template_slug
    union all select 'parties_terminees_pourcent', g.template_slug, round(100.0 * count(*) filter (where a.status = 'terminee') / count(*)) from attempts a join games g on g.id = a.game_id, b
      where a.started_at >= b.trente and a.started_at < b.fin - interval '1 hour' group by g.template_slug
  )`;

export async function mesurerJour(maintenant: Date) {
  const jour = decalerJour(momentLocal(maintenant).jour, -1);
  const depuis = decalerJour(jour, 1 - RATTRAPAGE);
  const d = t.metricsDaily;
  return avecSysteme("chiffres de la journée", async (tx) => {
    // Effacer puis écrire dans la même transaction : un chiffre devenu incalculable ne garde pas son ancienne valeur.
    await tx.delete(d).where(and(eq(d.day, jour), inArray(d.metric, [...MESURES])));
    const ecrites = await tx.execute<{ metric: string }>(sql`${calcul(jour)} insert into metrics_daily (day, metric, dimension, value) select ${jour}::date, metric, dimension, value from m where value is not null returning metric`);
    await tx.delete(d).where(and(eq(d.metric, "parties_jouees"), gte(d.day, depuis), lte(d.day, jour)));
    const parties = await tx.execute<{ day: string }>(sql`
      insert into metrics_daily (day, metric, dimension, value)
      select x.jour::date, 'parties_jouees', '', count(a.id) from generate_series(${depuis}::date, ${jour}::date, interval '1 day') x(jour)
      left join attempts a on a.status = 'terminee' and a.finished_at >= x.jour::timestamp at time zone 'America/Toronto' and a.finished_at < (x.jour::date + 1)::timestamp at time zone 'America/Toronto'
      group by 1 returning day`);
    return { jour, mesures: ecrites.rows.length, jours: parties.rows.length };
  });
}
