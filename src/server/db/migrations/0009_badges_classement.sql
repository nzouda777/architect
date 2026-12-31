CREATE TABLE "lesson_openings" (
	"student_id" uuid NOT NULL,
	"lesson_id" uuid NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_openings_student_id_lesson_id_pk" PRIMARY KEY("student_id","lesson_id")
);
--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "ranking_closed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "student_settings" ADD COLUMN "class_ranking" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "clue_shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_openings" ADD CONSTRAINT "lesson_openings_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_openings" ADD CONSTRAINT "lesson_openings_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_openings_lesson_id_idx" ON "lesson_openings" USING btree ("lesson_id");--> statement-breakpoint

-- Badges, leçons lues, classement de classe, accord retiré, équipe et jeu privé.
-- Compatible avec la version en ligne : rien n'écrivait `student_badges`, et les nouvelles colonnes ont une valeur de départ.

-- ============================================================ 1. Droits
ALTER TABLE lesson_openings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE lesson_openings FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Un badge ne vient que de app.mes_badges() : ni l'élève, ni l'enseignant, ni une tâche du serveur ne l'écrit.
REVOKE INSERT, UPDATE, DELETE ON student_badges FROM architect_app;--> statement-breakpoint
DO $$
DECLARE t text; droits text; nouvelle boolean;
BEGIN
  FOR t, droits, nouvelle IN SELECT * FROM (VALUES
    ('lesson_openings', 'SELECT, INSERT, UPDATE, DELETE', true), ('student_badges', 'SELECT, INSERT', true), ('badges', 'SELECT', true),
    ('student_settings', 'SELECT', true), ('lessons', 'SELECT', true), ('lesson_reads', 'INSERT', false), ('play_time', 'INSERT, UPDATE', false),
    ('attempts', 'UPDATE (check_status)', false)
  ) v(a, b, c) LOOP
    EXECUTE format('GRANT %s ON public.%I TO architect_interne', droits, t);
    IF nouvelle THEN EXECUTE format('CREATE POLICY interne ON public.%I TO architect_interne USING (true) WITH CHECK (true)', t); END IF;
  END LOOP;
END $$;--> statement-breakpoint

-- ============================================================ 2. Ce que la base retient pour les badges
-- `team_members.clue` s'efface à chaque partie neuve. À la fin d'une partie d'équipe, la base note donc si l'élève a ouvert un indice pour les autres.
-- La partie garde cette marque même si l'enseignant refait les équipes. Et un élève ne lève jamais lui-même un doute sur sa partie.
CREATE FUNCTION app.garder_partie() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF app.acteur() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.clue_shared := false;
    IF app.acteur() = 'eleve' AND NEW.check_status = 'valide' THEN RAISE EXCEPTION 'Une personne valide une partie, pas l''élève' USING ERRCODE = 'check_violation'; END IF;
    RETURN NEW;
  END IF;
  NEW.clue_shared := OLD.clue_shared;
  IF NEW.status = 'terminee' AND OLD.status = 'en_cours' AND NEW.team_id IS NOT NULL THEN
    NEW.clue_shared := EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = NEW.team_id AND m.student_id = NEW.student_id AND m.clue ~ '^ouverts:[0-9]');
  END IF;
  IF app.acteur() = 'eleve' AND NEW.check_status <> OLD.check_status AND (OLD.check_status <> 'ok' OR NEW.check_status = 'valide') THEN
    RAISE EXCEPTION 'Une personne valide une partie, pas l''élève' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER attempts_garde BEFORE INSERT OR UPDATE ON attempts FOR EACH ROW EXECUTE FUNCTION app.garder_partie();--> statement-breakpoint

-- Un score de tournoi accepté par une personne : ses parties en doute sont acceptées aussi, et comptent pour les badges.
CREATE FUNCTION app.accepter_parties() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE attempts a SET check_status = 'valide' FROM leagues l
  WHERE l.id = NEW.league_id AND a.tournament_id = l.tournament_id AND a.student_id = NEW.student_id AND a.check_status = 'a_verifier';
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER tournament_entries_accepte AFTER UPDATE OF check_status ON tournament_entries FOR EACH ROW
  WHEN (OLD.check_status IN ('a_verifier', 'refuse') AND NEW.check_status IN ('ok', 'valide')) EXECUTE FUNCTION app.accepter_parties();--> statement-breakpoint

-- La date de lecture est celle du serveur, même si l'appelant en donne une autre.
CREATE FUNCTION app.dater_lecture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF app.acteur() = 'eleve' THEN NEW.read_at := now(); END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER lesson_reads_date BEFORE INSERT ON lesson_reads FOR EACH ROW EXECUTE FUNCTION app.dater_lecture();--> statement-breakpoint

-- ============================================================ 3. Leçon lue, avec ses minutes
-- La leçon que cet élève peut lire, comme les règles de `lessons` le disent.
CREATE FUNCTION app.lecon_lisible(p_lecon uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT app.eleve() IS NOT NULL AND EXISTS (SELECT 1 FROM lessons l WHERE l.id = p_lecon AND (
    (l.class_id = ANY (app.classes_suivies()) AND l.status IN ('visible', 'terminee')) OR (l.class_id IS NULL AND l.owner_id IS NULL AND l.status = 'visible')))
$$;--> statement-breakpoint
-- À l'affichage de la leçon. Recharger la page garde la première heure, pendant trente minutes.
CREATE FUNCTION app.ouvrir_lecon(p_lecon uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app.lecon_lisible(p_lecon) THEN RETURN false; END IF;
  INSERT INTO lesson_openings AS o (student_id, lesson_id) VALUES (app.eleve(), p_lecon)
  ON CONFLICT (student_id, lesson_id) DO UPDATE SET opened_at = now() WHERE o.opened_at < now() - interval '30 minutes';
  RETURN true;
END $$;--> statement-breakpoint
-- Au bouton de fin, sur la dernière page. Rend les minutes ajoutées, trente au plus : une page oubliée ouverte ne compte pas des heures.
-- Sans ouverture connue, la leçon est lue quand même, avec zéro minute. NULL : leçon absente ou fermée.
CREATE FUNCTION app.finir_lecon(p_lecon uuid) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE debut timestamptz; m int := 0;
BEGIN
  IF NOT app.lecon_lisible(p_lecon) THEN RETURN NULL; END IF;
  INSERT INTO lesson_reads (lesson_id, student_id) VALUES (p_lecon, app.eleve()) ON CONFLICT (lesson_id, student_id) DO NOTHING;
  -- Une seule des deux fins simultanées retrouve l'ouverture : les minutes ne comptent qu'une fois.
  DELETE FROM lesson_openings o WHERE o.student_id = app.eleve() AND o.lesson_id = p_lecon RETURNING o.opened_at INTO debut;
  IF debut IS NOT NULL THEN m := least(30, round(extract(epoch FROM now() - debut) / 60))::int; END IF;
  IF m > 0 THEN
    INSERT INTO play_time AS p (student_id, day, class_id, activity, minutes)
    SELECT app.eleve(), (now() AT TIME ZONE 'America/Toronto')::date, l.class_id, 'lecon', m FROM lessons l WHERE l.id = p_lecon
    ON CONFLICT (student_id, day, class_id, activity) DO UPDATE SET minutes = least(1440, p.minutes + excluded.minutes);
  END IF;
  RETURN m;
END $$;--> statement-breakpoint

-- ============================================================ 4. Badges
-- Les parties qui comptent : finies, et ni refusées ni en attente d'une personne. En tournoi, le contrôle porte aussi sur l'inscription.
CREATE FUNCTION app.parties_valables(p_eleve uuid) RETURNS SETOF attempts LANGUAGE sql STABLE AS $$
  SELECT a.* FROM public.attempts a WHERE a.student_id = p_eleve AND a.status = 'terminee' AND a.check_status IN ('ok', 'valide')
    AND (a.tournament_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.tournament_entries e JOIN public.leagues l ON l.id = e.league_id
      WHERE l.tournament_id = a.tournament_id AND e.student_id = a.student_id AND e.check_status IN ('refuse', 'a_verifier')))
$$;--> statement-breakpoint
-- Pour l'élève connecté seulement, sans paramètre : personne ne demande les badges d'un autre.
-- Compte dans la base, donne ce qui est gagné, une fois et pour toujours, et rend chaque badge avec sa progression.
-- Aucune condition ne regarde la réussite, la vitesse ou les autres élèves.
CREATE FUNCTION app.mes_badges() RETURNS TABLE (badge text, gagne_le timestamptz, nouveau boolean, fait int, sur int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE moi uuid := app.eleve(); comptes jsonb; neufs text[];
BEGIN
  IF moi IS NULL THEN RETURN; END IF;
  WITH parties AS MATERIALIZED (SELECT * FROM app.parties_valables(moi))
  SELECT jsonb_build_object(
    'premiere-maison', (SELECT count(*) FROM (SELECT 1 FROM house_items h WHERE h.student_id = moi LIMIT 1) x),
    'dix-lecons', (SELECT count(*) FROM lesson_reads r WHERE r.student_id = moi),
    'bon-coequipier', (SELECT count(*) FROM parties p WHERE p.clue_shared),
    'champion-mots', (SELECT count(*) FROM parties p JOIN games g ON g.id = p.game_id WHERE g.template_slug IN ('mots', 'lettres', 'trous', 'phrase')),
    -- Un défi se finit par une partie, ou par un texte rendu.
    'cinq-defis', (SELECT count(*) FROM (SELECT p.assignment_id FROM parties p WHERE p.assignment_id IS NOT NULL UNION SELECT s.assignment_id FROM submissions s WHERE s.student_id = moi) x),
    'un-mois', (SELECT count(DISTINCT date_trunc('week', x.le AT TIME ZONE 'America/Toronto')) FROM (
      SELECT p.finished_at AS le FROM parties p UNION ALL SELECT r.read_at FROM lesson_reads r WHERE r.student_id = moi UNION ALL SELECT s.submitted_at FROM submissions s WHERE s.student_id = moi) x)
  ) INTO comptes;
  -- Toujours dans le même ordre : deux appels simultanés s'attendent au lieu de se bloquer, et un seul voit « nouveau ».
  WITH gagnes AS (
    INSERT INTO student_badges (student_id, badge_slug)
    SELECT moi, b.slug FROM badges b JOIN app.but_des_badges() x ON x.badge = b.slug WHERE (comptes ->> b.slug)::int >= x.sur ORDER BY b.slug
    ON CONFLICT (student_id, badge_slug) DO NOTHING RETURNING badge_slug)
  SELECT coalesce(array_agg(g.badge_slug), '{}') INTO neufs FROM gagnes g;
  RETURN QUERY
    SELECT b.slug, sb.earned_at, b.slug = ANY (neufs), CASE WHEN sb.id IS NOT NULL THEN x.sur ELSE least((comptes ->> b.slug)::int, x.sur) END, x.sur
    FROM badges b JOIN app.but_des_badges() x ON x.badge = b.slug LEFT JOIN student_badges sb ON sb.badge_slug = b.slug AND sb.student_id = moi
    ORDER BY b.position, b.slug;
END $$;--> statement-breakpoint
CREATE FUNCTION app.but_des_badges() RETURNS TABLE (badge text, sur int) LANGUAGE sql IMMUTABLE AS $$
  VALUES ('premiere-maison', 1), ('dix-lecons', 10), ('bon-coequipier', 1), ('champion-mots', 10), ('cinq-defis', 5), ('un-mois', 4)
$$;--> statement-breakpoint

-- ============================================================ 5. Classement de classe
-- L'élève seul choisit de se comparer. Un parent agit par son accord, l'enseignant par la fermeture de sa classe.
CREATE FUNCTION app.garder_choix() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF app.acteur() IS NULL OR app.acteur() = 'eleve' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN NEW.class_ranking := false;
  ELSIF NEW.class_ranking <> OLD.class_ranking THEN RAISE EXCEPTION 'L''élève choisit lui-même de se comparer' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER student_settings_choix BEFORE INSERT OR UPDATE ON student_settings FOR EACH ROW EXECUTE FUNCTION app.garder_choix();--> statement-breakpoint
-- Les trois premiers rangs de la semaine, puis moi avec mes briques si je n'y suis pas : `rang` est alors vide.
-- Rend zéro ligne, sans dire pourquoi, si je ne participe pas, si la classe est fermée ou si nous sommes moins de trois.
-- Participer : inscrit aujourd'hui, choix ouvert, accord « tournois » en cours, et un nom de jeu qui ne contient pas son prénom.
CREATE FUNCTION app.classement_classe(p_classe uuid) RETURNS TABLE (rang bigint, pseudo text, briques bigint, moi boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH participants AS MATERIALIZED (
    SELECT s.id, s.pseudo FROM classes c JOIN enrollments e ON e.class_id = c.id AND e.left_at IS NULL
    JOIN students s ON s.id = e.student_id AND s.erase_by IS NULL JOIN student_settings r ON r.student_id = s.id AND r.class_ranking
    WHERE c.id = p_classe AND c.archived_at IS NULL AND NOT c.ranking_closed AND c.id = ANY (app.classes_suivies()) AND app.eleve() IS NOT NULL
      AND s.pseudo IS NOT NULL AND app.accord(s.id, 'compte') AND app.accord(s.id, 'tournois')
      AND NOT array_remove(regexp_split_to_array(app.sans_accents(s.first_name), '[^a-z]+'), '') && regexp_split_to_array(app.sans_accents(s.pseudo), '[^a-z]+')
  ), ouvert AS (
    SELECT 1 FROM participants p HAVING count(*) >= 3 AND bool_or(p.id = app.eleve())
  ), totaux AS (
    SELECT p.id, p.pseudo, coalesce(sum(b.delta), 0) AS total FROM ouvert, participants p
    LEFT JOIN LATERAL (SELECT b.delta FROM brick_ledger b JOIN app.parties_valables(p.id) a ON a.id = b.attempt_id
      WHERE b.student_id = p.id AND b.reason = 'partie' AND a.finished_at >= date_trunc('week', now() AT TIME ZONE 'America/Toronto') AT TIME ZONE 'America/Toronto') b ON true
    GROUP BY p.id, p.pseudo
  ), rangs AS (
    -- Sans brique cette semaine, pas de rang : personne n'est montré avec zéro, sauf à soi-même.
    SELECT CASE WHEN t.total > 0 THEN rank() OVER (ORDER BY t.total DESC) END AS rang, t.pseudo, t.total, t.id = app.eleve() AS moi FROM totaux t
  )
  SELECT CASE WHEN r.rang <= 3 THEN r.rang END, r.pseudo, r.total, r.moi FROM rangs r WHERE r.rang <= 3 OR r.moi
  ORDER BY (r.rang <= 3) IS NOT TRUE, r.rang, r.pseudo
$$;--> statement-breakpoint

-- ============================================================ 6. Accord retiré, élève parti
-- Un accord retiré enlève l'élève du classement et de la finale tout de suite. Un élève parti quitte aussi le tournoi de cette classe.
CREATE FUNCTION app.participants_ligue(p_ligue uuid) RETURNS TABLE (inscription uuid, eleve uuid, pseudo text, finaliste boolean, prete timestamptz, controle text, tournoi uuid)
LANGUAGE sql STABLE AS $$
  SELECT e.id, e.student_id, e.pseudo, e.finalist, e.ready_at, e.check_status, l.tournament_id
  FROM public.leagues l JOIN public.tournaments t ON t.id = l.tournament_id JOIN public.tournament_entries e ON e.league_id = l.id
  JOIN LATERAL (SELECT c.granted FROM public.consents c WHERE c.student_id = e.student_id AND c.scope = 'tournois' ORDER BY c.signed_at DESC, c.id DESC LIMIT 1) d ON d.granted
  WHERE l.id = p_ligue AND (t.class_id IS NULL OR EXISTS (SELECT 1 FROM public.enrollments i WHERE i.class_id = t.class_id AND i.student_id = e.student_id AND i.left_at IS NULL))
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.classement(p_ligue uuid, p_debut timestamptz, p_fin timestamptz, p_limite int DEFAULT 6)
RETURNS TABLE (rang bigint, pseudo text, points bigint, moi boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH inscrits AS MATERIALIZED (
    SELECT * FROM app.participants_ligue(p_ligue)
  ), permis AS (
    SELECT l.id FROM leagues l JOIN tournaments t ON t.id = l.tournament_id WHERE l.id = p_ligue AND (
      EXISTS (SELECT 1 FROM inscrits i WHERE i.eleve = app.eleve())
      OR EXISTS (SELECT 1 FROM tournament_entries e WHERE e.league_id = l.id AND e.student_id = ANY (app.mes_enfants()))
      OR t.class_id = ANY (app.mes_classes()) OR app.equipe('administration'))
  ), parties AS (
    SELECT i.inscription, a.points, row_number() OVER (PARTITION BY i.inscription, date_trunc('week', a.finished_at AT TIME ZONE 'America/Toronto') ORDER BY a.points DESC, a.finished_at) AS n
    FROM permis JOIN inscrits i ON i.controle <> 'refuse'
    JOIN attempts a ON a.tournament_id = i.tournoi AND a.student_id = i.eleve
    WHERE a.status = 'terminee' AND a.check_status <> 'refuse' AND a.finished_at >= p_debut AND a.finished_at < p_fin
  ), totaux AS (
    SELECT p.inscription, sum(p.points) AS total FROM parties p WHERE p.n <= 5 GROUP BY p.inscription
  ), rangs AS (
    SELECT rank() OVER (ORDER BY t.total DESC) AS rang, i.pseudo, t.total, coalesce(i.eleve = app.eleve() OR i.eleve = ANY (app.mes_enfants()), false) AS moi
    FROM totaux t JOIN inscrits i ON i.inscription = t.inscription
  )
  SELECT r.rang, r.pseudo, r.total, r.moi FROM rangs r WHERE r.rang <= least(p_limite, 50) OR r.moi ORDER BY r.rang, r.pseudo
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.finale_presence(p_ligue uuid) RETURNS TABLE (finalistes bigint, presents bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT count(*), count(i.prete) FROM app.participants_ligue(p_ligue) i WHERE i.finaliste AND app.acteur() IS NOT NULL
$$;--> statement-breakpoint
-- Un élève parti ne voit plus l'équipe, et l'équipe ne le voit plus.
CREATE OR REPLACE FUNCTION app.equipes_de_l_eleve() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(tm.team_id), '{}') FROM team_members tm
  JOIN enrollments e ON e.class_id = tm.class_id AND e.student_id = tm.student_id AND e.left_at IS NULL WHERE tm.student_id = app.eleve()
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.mon_equipe(p_equipe uuid) RETURNS TABLE (membre uuid, prenom text, initiale text, prete boolean, moi boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT tm.id, s.first_name, s.last_initial, tm.ready_at IS NOT NULL, s.id = app.eleve()
  FROM team_members tm JOIN students s ON s.id = tm.student_id
  JOIN enrollments e ON e.class_id = tm.class_id AND e.student_id = tm.student_id AND e.left_at IS NULL
  WHERE tm.team_id = p_equipe AND p_equipe = ANY (app.equipes_de_l_eleve())
  ORDER BY (s.id = app.eleve()) DESC, s.first_name
$$;--> statement-breakpoint

-- ============================================================ 7. Jeu privé reçu d'une équipe : son titre, jamais ses réponses
-- Le jeu doit être à un enseignant de la classe de l'équipe : une équipe n'ouvre pas le jeu d'un inconnu.
CREATE FUNCTION app.jeux_de_mes_equipes() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(DISTINCT g.id), '{}') FROM teams t JOIN games g ON g.id = t.game_id
  JOIN class_teachers ct ON ct.class_id = t.class_id AND ct.user_id = g.owner_id
  WHERE t.id = ANY (app.equipes_de_l_eleve()) AND t.status <> 'terminee'
$$;--> statement-breakpoint
CREATE POLICY coequipier_lit ON games FOR SELECT TO architect_app USING (status = 'pret' AND deleted_at IS NULL AND id = ANY ((SELECT app.jeux_de_mes_equipes())::uuid[]));--> statement-breakpoint
-- Avant, lire un jeu ouvrait aussi ses versions, donc ses réponses. Pour un élève, il faut maintenant une des raisons de `ouvert_lit`, l'équipe ne suffit pas.
DROP POLICY jeu_lit ON game_versions;--> statement-breakpoint
CREATE POLICY jeu_lit ON game_versions FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM games g WHERE g.id = game_id AND (
  (SELECT app.eleve()) IS NULL OR g.owner_id IS NULL
  OR EXISTS (SELECT 1 FROM library_items li WHERE li.game_id = g.id AND li.status = 'publie')
  OR EXISTS (SELECT 1 FROM assignments a WHERE a.game_id = g.id)
  OR EXISTS (SELECT 1 FROM tournaments t WHERE t.game_id = g.id))));--> statement-breakpoint

-- ============================================================ 8. Propriété et droits d'exécution
GRANT CREATE ON SCHEMA app TO architect_interne;--> statement-breakpoint
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS nom FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE p.pronamespace = 'app'::regnamespace AND p.prosecdef AND r.rolname <> 'architect_interne' LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO architect_interne', f.nom);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.nom);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO architect_interne, architect_app', f.nom);
  END LOOP;
END $$;--> statement-breakpoint
REVOKE CREATE ON SCHEMA app FROM architect_interne;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.parties_valables(uuid), app.participants_ligue(uuid), app.but_des_badges(), app.dater_lecture(), app.garder_choix() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.parties_valables(uuid), app.participants_ligue(uuid), app.but_des_badges() TO architect_interne;--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION app.garder_partie(), app.accepter_parties(), app.lecon_lisible(uuid) FROM architect_app;
