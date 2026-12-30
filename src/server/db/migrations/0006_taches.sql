ALTER TABLE "billing_customers" DROP CONSTRAINT "billing_customers_titulaire_ck";--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN "target_id" uuid;--> statement-breakpoint
ALTER TABLE "billing_customers" ADD COLUMN "anonymized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_customers" ADD CONSTRAINT "billing_customers_titulaire_ck" CHECK (num_nonnulls("billing_customers"."user_id", "billing_customers"."school_id") = case when "billing_customers"."anonymized_at" is null then 1 else 0 end);--> statement-breakpoint

-- ============================================================ Effacement
-- Entrer dans son compte est un signe de vie : les sessions s'effacent après un jour, la date reste.
CREATE FUNCTION app.noter_entree() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE students s SET last_active_at = greatest(s.last_active_at, NEW.created_at) WHERE s.id = NEW.student_id;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER student_sessions_entree AFTER INSERT ON student_sessions FOR EACH ROW EXECUTE FUNCTION app.noter_entree();--> statement-breakpoint
-- Dernier signe de vie d'un élève : une entrée, une partie, du temps compté, une leçon lue ou un texte rendu. Sinon, la création.
CREATE FUNCTION app.derniere_activite(p_eleve uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT greatest(s.created_at, s.last_active_at,
    (SELECT max(a.started_at) FROM attempts a WHERE a.student_id = s.id),
    (SELECT max(p.day)::timestamptz FROM play_time p WHERE p.student_id = s.id),
    (SELECT max(l.read_at) FROM lesson_reads l WHERE l.student_id = s.id),
    (SELECT max(b.submitted_at) FROM submissions b WHERE b.student_id = s.id))
  FROM students s WHERE s.id = p_eleve
$$;--> statement-breakpoint
-- Élèves à effacer : la date promise est passée, ou douze mois sans activité.
CREATE FUNCTION app.eleves_a_effacer(p_limite int DEFAULT 500) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.id FROM students s WHERE app.systeme() AND (s.erase_by <= now()
    OR (s.created_at < now() - interval '12 months' AND coalesce(s.last_active_at, s.created_at) < now() - interval '12 months' AND app.derniere_activite(s.id) < now() - interval '12 months'))
  ORDER BY s.erase_by NULLS LAST, s.id LIMIT p_limite
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION app.effacer_eleve(p_eleve uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app.systeme() THEN RAISE EXCEPTION 'Réservé aux tâches planifiées' USING ERRCODE = 'insufficient_privilege'; END IF;
  DELETE FROM students s WHERE s.id = p_eleve AND (s.erase_by IS NOT NULL OR app.derniere_activite(s.id) < now() - interval '12 months');
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO audit_log (actor_kind, action, target_kind, target_id) VALUES ('systeme', 'eleve_efface', 'eleve', p_eleve);
  RETURN true;
END $$;--> statement-breakpoint

-- Efface un compte d'adulte une fois sa date passée. Rend faux si rien n'est à effacer, ou si un abonnement court encore chez Stripe :
-- on n'efface jamais une personne qui continue de payer. Ce qui sert à d'autres reste, sans son nom :
--   factures (client anonyme), parties des élèves (jeu retiré, sans auteur ni phrase du cours), classes d'une école.
CREATE OR REPLACE FUNCTION app.effacer_compte(p_utilisateur uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE adresse text; client uuid;
BEGIN
  IF NOT app.systeme() THEN RAISE EXCEPTION 'Réservé aux tâches planifiées' USING ERRCODE = 'insufficient_privilege'; END IF;
  SELECT u.email INTO adresse FROM users u WHERE u.id = p_utilisateur AND u.erase_by <= now() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT b.id INTO client FROM billing_customers b WHERE b.user_id = p_utilisateur FOR UPDATE;
  IF EXISTS (SELECT 1 FROM subscriptions s WHERE s.customer_id = client AND s.status IN ('actif', 'echec') AND s.stripe_subscription_id IS NOT NULL) THEN RETURN false; END IF;

  -- Paiement : la loi demande de garder les factures.
  UPDATE subscriptions s SET status = 'arrete', ended_at = coalesce(s.ended_at, now()), updated_at = now() WHERE s.customer_id = client AND s.status <> 'arrete';
  UPDATE billing_customers b SET user_id = NULL, anonymized_at = now(), billing_email = '', postal_code = NULL, card_brand = NULL, card_last4 = NULL, card_exp_month = NULL, card_exp_year = NULL, updated_at = now() WHERE b.id = client;

  -- Jeux déjà donnés ou joués : retirés partout, sans auteur ni copie du cours. Les autres partent avec le compte.
  WITH gardes AS (
    UPDATE games g SET owner_id = NULL, course_id = NULL, status = 'retire', deleted_at = coalesce(g.deleted_at, now()), updated_at = now()
    WHERE g.owner_id = p_utilisateur AND (EXISTS (SELECT 1 FROM attempts a WHERE a.game_id = g.id) OR EXISTS (SELECT 1 FROM assignments d WHERE d.game_id = g.id) OR EXISTS (SELECT 1 FROM tournaments x WHERE x.game_id = g.id))
    RETURNING g.id
  ), bibliotheque AS (DELETE FROM library_items l USING gardes g WHERE l.game_id = g.id)
  UPDATE game_items i SET source_text = CASE WHEN i.by_ai THEN '' END, sentence_id = NULL FROM game_versions v, gardes g WHERE v.game_id = g.id AND i.game_version_id = v.id;

  -- Une classe sans école ni autre enseignant se ferme : son code ne marche plus.
  WITH seules AS (
    UPDATE classes c SET archived_at = now() FROM class_teachers ct
    WHERE ct.class_id = c.id AND ct.user_id = p_utilisateur AND c.school_id IS NULL AND c.archived_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM class_teachers o WHERE o.class_id = c.id AND o.user_id <> p_utilisateur)
    RETURNING c.id
  ) UPDATE class_codes k SET revoked_at = now() FROM seules s WHERE k.class_id = s.id AND k.revoked_at IS NULL;

  -- Son courriel, là où il n'est pas relié au compte.
  DELETE FROM support_tickets x WHERE x.user_id = p_utilisateur OR lower(x.contact_email) = adresse;
  DELETE FROM invitations x WHERE lower(x.email) = adresse;
  UPDATE quotes q SET contact_name = '', contact_email = '' WHERE lower(q.contact_email) = adresse;
  UPDATE data_requests d SET status = 'faite', done_at = now() WHERE d.requested_by = p_utilisateur AND d.kind = 'suppression' AND d.status IN ('recue', 'en_cours');

  DELETE FROM users u WHERE u.id = p_utilisateur;
  INSERT INTO audit_log (actor_kind, action, target_kind, target_id) VALUES ('systeme', 'compte_efface', 'compte', p_utilisateur);
  RETURN true;
END $$;--> statement-breakpoint

DO $$
DECLARE t text; droits text; nouvelle boolean;
BEGIN
  FOR t, droits, nouvelle IN SELECT * FROM (VALUES
    ('billing_customers', 'UPDATE', false), ('subscriptions', 'SELECT, UPDATE', true), ('games', 'UPDATE', false), ('game_versions', 'SELECT', true), ('game_items', 'SELECT, UPDATE', true),
    ('library_items', 'SELECT, DELETE', true), ('classes', 'UPDATE', false), ('support_tickets', 'SELECT, DELETE', true), ('invitations', 'DELETE', false), ('quotes', 'SELECT, UPDATE', true), ('data_requests', 'UPDATE', false),
    ('lesson_reads', 'SELECT', true), ('submissions', 'SELECT', true)
  ) v(a, b, c) LOOP
    EXECUTE format('GRANT %s ON public.%I TO architect_interne', droits, t);
    IF nouvelle THEN EXECUTE format('CREATE POLICY interne ON public.%I TO architect_interne USING (true) WITH CHECK (true)', t); END IF;
  END LOOP;
END $$;--> statement-breakpoint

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
REVOKE EXECUTE ON FUNCTION app.derniere_activite(uuid), app.noter_entree() FROM architect_app;
