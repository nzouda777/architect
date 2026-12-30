CREATE TABLE "family_devices" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "family_devices_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "known_devices" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"device_hash" text NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "last_active_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "mfa_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "spaces" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "family_devices" ADD CONSTRAINT "family_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "known_devices" ADD CONSTRAINT "known_devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "family_devices_user_id_idx" ON "family_devices" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "family_devices_expires_at_idx" ON "family_devices" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "known_devices_uq" ON "known_devices" USING btree ("user_id","device_hash");--> statement-breakpoint
CREATE INDEX "known_devices_vu_idx" ON "known_devices" USING btree ("last_seen_at");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_spaces_ck" CHECK ("users"."spaces" <@ array['enseignant', 'famille']::text[]);--> statement-breakpoint

-- ============================================================ À partir d'ici, écrit à la main : accès, puis fonctions d'entrée.
ALTER TABLE known_devices ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE known_devices FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE family_devices ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE family_devices FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON known_devices TO architect_auth;--> statement-breakpoint
CREATE POLICY auth_tout ON known_devices TO architect_auth USING (true) WITH CHECK (true);--> statement-breakpoint
GRANT SELECT (last_active_at) ON sessions TO architect_app;--> statement-breakpoint
GRANT SELECT, UPDATE, DELETE ON sessions TO architect_interne;--> statement-breakpoint
GRANT DELETE ON verifications, known_devices TO architect_interne;--> statement-breakpoint
GRANT SELECT ON verifications, known_devices TO architect_interne;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON family_devices TO architect_interne;--> statement-breakpoint
GRANT UPDATE (status, erase_by, updated_at) ON users TO architect_interne;--> statement-breakpoint
GRANT INSERT ON consent_requests, data_requests TO architect_interne;--> statement-breakpoint
GRANT DELETE ON student_credentials TO architect_interne;--> statement-breakpoint
CREATE POLICY interne ON sessions TO architect_interne USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY interne ON verifications TO architect_interne USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY interne ON known_devices TO architect_interne USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY interne ON family_devices TO architect_interne USING (true) WITH CHECK (true);--> statement-breakpoint

-- ============================================================ Limite d'essais : même calcul qu'avant, avec un plafond d'attente réglable.
-- Un blocage par courriel doit rester court : sinon un inconnu pourrait priver quelqu'un de ses liens pendant une journée.
DROP FUNCTION app.compter_essai(text, text, int, interval, interval);--> statement-breakpoint
CREATE FUNCTION app.compter_essai(p_action text, p_cle text, p_max int, p_fenetre interval, p_blocage interval DEFAULT NULL, p_plafond interval DEFAULT '24 hours')
RETURNS TABLE (autorise boolean, reste int, attendre_secondes int)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO rate_limits AS r (action, key, window_start, count, updated_at) VALUES (p_action, p_cle, now(), 1, now())
  ON CONFLICT (action, key) DO UPDATE SET
    count = CASE WHEN r.blocked_until > now() THEN r.count WHEN r.window_start + p_fenetre <= now() OR r.blocked_until <= now() THEN 1 ELSE r.count + 1 END,
    window_start = CASE WHEN r.blocked_until > now() THEN r.window_start WHEN r.window_start + p_fenetre <= now() OR r.blocked_until <= now() THEN now() ELSE r.window_start END,
    blocked_until = CASE
      WHEN r.blocked_until > now() THEN r.blocked_until
      WHEN r.window_start + p_fenetre <= now() OR r.blocked_until <= now() THEN NULL
      WHEN r.count + 1 > p_max THEN now() + least(coalesce(p_blocage, p_fenetre) * power(2, least(r.strikes, 10)), p_plafond, interval '24 hours') END,
    strikes = CASE
      WHEN r.blocked_until > now() THEN r.strikes
      WHEN r.window_start + p_fenetre * 4 <= now() THEN 0
      WHEN r.blocked_until IS NULL AND r.window_start + p_fenetre > now() AND r.count + 1 > p_max THEN r.strikes + 1
      ELSE r.strikes END,
    updated_at = now()
  RETURNING r.blocked_until IS NULL AND r.count <= p_max, greatest(p_max - r.count, 0), coalesce(ceil(extract(epoch FROM r.blocked_until - now()))::int, 0)
$$;--> statement-breakpoint
-- Débloquer à la main (AdmSecurite), ou après une réussite (double vérification).
CREATE FUNCTION app.oublier_essais(p_action text, p_cle text) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH d AS (DELETE FROM rate_limits WHERE action = p_action AND key = p_cle AND (app.equipe('administration') OR app.systeme()) RETURNING 1) SELECT EXISTS (SELECT 1 FROM d)
$$;--> statement-breakpoint
CREATE FUNCTION connexion.oublier_essais(p_action text, p_cle text) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH d AS (DELETE FROM rate_limits WHERE action = p_action AND key = p_cle RETURNING 1) SELECT EXISTS (SELECT 1 FROM d)
$$;--> statement-breakpoint

-- ============================================================ Session d'un adulte : durée, inactivité, rôles et espaces, en une requête.
-- Équipe : 8 heures et 30 minutes sans activité. Autres : 30 jours et 7 jours. Une session finie est effacée tout de suite.
CREATE FUNCTION connexion.session_adulte(p_session uuid)
RETURNS TABLE (etat text, roles text[], espaces text[], mfa_le timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s sessions%ROWTYPE; u users%ROWTYPE; r text[]; e text[]; repos interval; duree interval;
BEGIN
  SELECT * INTO s FROM sessions x WHERE x.id = p_session;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO u FROM users x WHERE x.id = s.user_id;
  IF u.status <> 'actif' THEN
    DELETE FROM sessions x WHERE x.id = s.id;
    RETURN QUERY SELECT 'suspendue', '{}'::text[], '{}'::text[], NULL::timestamptz; RETURN;
  END IF;
  SELECT coalesce(array_agg(x.role ORDER BY x.role), '{}') INTO r FROM staff_roles x WHERE x.user_id = u.id AND x.revoked_at IS NULL;
  duree := CASE WHEN cardinality(r) > 0 THEN interval '8 hours' ELSE interval '30 days' END;
  repos := CASE WHEN cardinality(r) > 0 THEN interval '30 minutes' ELSE interval '7 days' END;
  IF s.last_active_at + repos <= now() OR s.created_at + duree <= now() OR s.expires_at <= now() THEN
    DELETE FROM sessions x WHERE x.id = s.id;
    RETURN QUERY SELECT 'inactive', '{}'::text[], '{}'::text[], NULL::timestamptz; RETURN;
  END IF;
  IF s.last_active_at < now() - interval '1 minute' THEN
    UPDATE sessions x SET last_active_at = now() WHERE x.id = s.id;
    UPDATE users x SET last_seen_at = now() WHERE x.id = u.id AND (x.last_seen_at IS NULL OR x.last_seen_at < now() - interval '10 minutes');
  END IF;
  e := ARRAY(SELECT y FROM (VALUES
    (1, 'enseignant', 'enseignant' = ANY (u.spaces) OR EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.role = 'enseignant' AND m.status = 'actif') OR EXISTS (SELECT 1 FROM class_teachers c WHERE c.user_id = u.id)),
    (2, 'famille', 'famille' = ANY (u.spaces) OR EXISTS (SELECT 1 FROM guardianships g WHERE g.user_id = u.id)),
    (3, 'ecole', EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.role = 'direction' AND m.status = 'actif'))) v(n, y, ok) WHERE ok ORDER BY n);
  RETURN QUERY SELECT 'ouverte', r, e, s.mfa_at;
END $$;--> statement-breakpoint
GRANT UPDATE (last_seen_at) ON users TO architect_interne;--> statement-breakpoint

-- ============================================================ Appareil familial (CptProfils)
CREATE FUNCTION connexion.ouvrir_famille(p_parent uuid, p_jeton text) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH d AS (
    INSERT INTO family_devices (user_id, token_hash, expires_at) SELECT u.id, p_jeton, now() + interval '180 days' FROM users u
    WHERE u.id = p_parent AND u.status = 'actif' AND EXISTS (SELECT 1 FROM guardianships g WHERE g.user_id = u.id) RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM d)
$$;--> statement-breakpoint
-- Image : aucune (jamais choisie), fermee (trois erreurs) ou prete.
CREATE FUNCTION connexion.profils_famille(p_jeton text) RETURNS TABLE (eleve uuid, prenom text, annee smallint, image text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.id, s.first_name, s.grade, CASE WHEN c.image_hash IS NULL THEN 'aucune' WHEN c.image_locked_at IS NOT NULL THEN 'fermee' ELSE 'prete' END
  FROM family_devices f JOIN users u ON u.id = f.user_id AND u.status = 'actif' JOIN guardianships g ON g.user_id = f.user_id
  JOIN students s ON s.id = g.student_id AND s.erase_by IS NULL LEFT JOIN student_credentials c ON c.student_id = s.id
  WHERE f.token_hash = p_jeton AND f.expires_at > now() AND app.accord(s.id, 'compte') ORDER BY g.created_at, s.first_name
$$;--> statement-breakpoint
CREATE FUNCTION connexion.fermer_famille(p_jeton text) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$ DELETE FROM family_devices WHERE token_hash = p_jeton $$;--> statement-breakpoint
CREATE FUNCTION app.oublier_appareils_famille() RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$ DELETE FROM family_devices WHERE user_id = app.adulte_actif() $$;--> statement-breakpoint

-- ============================================================ Entrée d'un élève : trois premières preuves possibles, code de classe, carte ou appareil familial.
CREATE FUNCTION connexion.etat_carte(p_carte text) RETURNS TABLE (eleve uuid, prenom text, initiale text, image text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT x.eleve, x.prenom, x.initiale, CASE WHEN c.image_hash IS NULL THEN 'aucune' WHEN c.image_locked_at IS NOT NULL THEN 'fermee' ELSE 'prete' END
  FROM connexion.eleve_par_carte(p_carte) x JOIN student_credentials c ON c.student_id = x.eleve
$$;--> statement-breakpoint
DROP FUNCTION connexion.entrer_par_image(uuid, text, text, text, text, timestamptz);--> statement-breakpoint
CREATE FUNCTION connexion.entrer_par_image(p_eleve uuid, p_code text, p_carte text, p_image text, p_session text, p_expire timestamptz, p_famille text DEFAULT NULL)
RETURNS TABLE (resultat text, essais_restants int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c student_credentials%ROWTYPE; n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM connexion.eleves_par_code(p_code) x WHERE x.eleve = p_eleve)
     AND NOT EXISTS (SELECT 1 FROM connexion.eleve_par_carte(p_carte) x WHERE x.eleve = p_eleve)
     AND NOT EXISTS (SELECT 1 FROM connexion.profils_famille(p_famille) x WHERE x.eleve = p_eleve) THEN
    RETURN QUERY SELECT 'refuse', 0; RETURN;
  END IF;
  SELECT * INTO c FROM student_credentials x WHERE x.student_id = p_eleve FOR UPDATE;
  IF NOT FOUND OR c.image_hash IS NULL THEN RETURN QUERY SELECT 'sans_image', 0; RETURN; END IF;
  IF c.image_locked_at IS NOT NULL THEN RETURN QUERY SELECT 'bloque', 0; RETURN; END IF;
  IF c.image_hash = p_image THEN
    UPDATE student_credentials x SET failed_image_count = 0 WHERE x.student_id = p_eleve;
    INSERT INTO student_sessions (student_id, token_hash, method, expires_at) VALUES (p_eleve, p_session, 'image', least(p_expire, now() + interval '12 hours'));
    RETURN QUERY SELECT 'ouvert', 3; RETURN;
  END IF;
  n := c.failed_image_count + 1;
  UPDATE student_credentials x SET failed_image_count = n, image_locked_at = CASE WHEN n >= 3 THEN now() END WHERE x.student_id = p_eleve;
  IF n >= 3 THEN
    INSERT INTO notifications (user_id, kind, title, screen, target_id)
    SELECT DISTINCT ct.user_id, 'carte_bloquee', 'Un élève a besoin de sa carte', 'PrfFiche', p_eleve FROM enrollments e JOIN class_teachers ct ON ct.class_id = e.class_id WHERE e.student_id = p_eleve AND e.left_at IS NULL;
  END IF;
  RETURN QUERY SELECT CASE WHEN n >= 3 THEN 'bloque' ELSE 'faux' END, 3 - n;
END $$;--> statement-breakpoint
-- Première image, ou nouvelle image après trois erreurs. Le code de classe ne suffit pas : toute la classe le connaît. Il faut la carte ou l'appareil familial.
CREATE FUNCTION connexion.choisir_image(p_eleve uuid, p_carte text, p_famille text, p_image text, p_session text, p_expire timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM connexion.eleve_par_carte(p_carte) x WHERE x.eleve = p_eleve) AND NOT EXISTS (SELECT 1 FROM connexion.profils_famille(p_famille) x WHERE x.eleve = p_eleve) THEN RETURN false; END IF;
  INSERT INTO student_credentials AS c (student_id, image_hash) VALUES (p_eleve, p_image)
  ON CONFLICT (student_id) DO UPDATE SET image_hash = excluded.image_hash, failed_image_count = 0, image_locked_at = NULL, updated_at = now() WHERE c.image_hash IS NULL OR c.image_locked_at IS NOT NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO student_sessions (student_id, token_hash, method, expires_at) VALUES (p_eleve, p_session, 'image', least(p_expire, now() + interval '12 hours'));
  RETURN true;
END $$;--> statement-breakpoint
GRANT INSERT ON student_credentials TO architect_interne;--> statement-breakpoint

-- ============================================================ Accord parental
CREATE FUNCTION connexion.courriel_accord(p_empreinte text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT q.parent_email FROM consent_requests q WHERE q.token_hash = p_empreinte AND q.expires_at > now() AND q.status <> 'annulee'
$$;--> statement-breakpoint
CREATE FUNCTION connexion.signataire_accord(p_empreinte text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.signer_name FROM consent_requests q JOIN consents c ON c.request_id = q.id AND c.scope = 'compte' WHERE q.token_hash = p_empreinte AND q.status = 'acceptee' AND q.expires_at > now() ORDER BY c.signed_at DESC LIMIT 1
$$;--> statement-breakpoint
-- Refus : la trace reste (sans nom ni courriel), ce qui a été saisi ou créé pour l'enfant disparaît, l'enseignant est prévenu sans explication.
-- Un élève ajouté par l'enseignant garde son prénom dans la liste de classe : il reçoit les fiches sur papier. Un enfant ajouté par son parent est effacé.
CREATE FUNCTION connexion.refuser_accord(p_empreinte text, p_utilisateur uuid DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE q consent_requests%ROWTYPE;
BEGIN
  IF NOT connexion.repondre_accord(p_empreinte, 'Refus', false, false, false, p_utilisateur) THEN RETURN false; END IF;
  SELECT * INTO q FROM consent_requests x WHERE x.token_hash = p_empreinte;
  DELETE FROM student_credentials x WHERE x.student_id = q.student_id;
  UPDATE student_sessions x SET revoked_at = now() WHERE x.student_id = q.student_id AND x.revoked_at IS NULL;
  UPDATE students x SET pseudo = NULL, avatar = NULL, updated_at = now() WHERE x.id = q.student_id;
  INSERT INTO notifications (user_id, kind, title, screen, target_id)
  SELECT DISTINCT ct.user_id, 'compte', 'Un élève travaille sur papier', 'PrfEleves', q.class_id FROM class_teachers ct WHERE ct.class_id = q.class_id;
  DELETE FROM students s WHERE s.id = q.student_id AND s.origin = 'famille' AND NOT EXISTS (SELECT 1 FROM consents c WHERE c.student_id = s.id AND c.granted);
  RETURN true;
END $$;--> statement-breakpoint
-- « Je veux quand même donner mon accord » : la même demande se rouvre, tant qu'elle n'a pas expiré et qu'aucune autre n'est partie.
CREATE FUNCTION connexion.rouvrir_accord(p_empreinte text) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH r AS (UPDATE consent_requests q SET status = 'envoyee', answered_at = NULL WHERE q.token_hash = p_empreinte AND q.status = 'refusee' AND q.expires_at > now()
    AND NOT EXISTS (SELECT 1 FROM consent_requests x WHERE x.student_id = q.student_id AND x.status = 'envoyee') RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM r)
$$;--> statement-breakpoint
-- Un parent connecté ouvre la demande pour l'enfant qu'il vient d'ajouter (CptParent, FamEnfant).
CREATE FUNCTION app.demander_accord(p_eleve uuid, p_empreinte text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE moi uuid := app.adulte_actif();
BEGIN
  IF NOT (p_eleve = ANY (app.mes_enfants())) THEN RETURN false; END IF;
  UPDATE consent_requests x SET status = 'annulee' WHERE x.student_id = p_eleve AND x.status = 'envoyee';
  INSERT INTO consent_requests (student_id, class_id, version_id, requested_by, parent_email, token_hash, expires_at)
  SELECT p_eleve, (SELECT e.class_id FROM enrollments e WHERE e.student_id = p_eleve AND e.left_at IS NULL ORDER BY e.created_at DESC LIMIT 1), app.version_accord(), u.id, u.email, p_empreinte, now() + interval '30 days' FROM users u WHERE u.id = moi;
  RETURN true;
END $$;--> statement-breakpoint

-- Un code de classe est-il bon ? Sert à répondre « code inconnu » sans rien créer.
CREATE FUNCTION app.code_existe(p_code text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT app.adulte_actif() IS NOT NULL AND EXISTS (SELECT 1 FROM class_codes c JOIN classes k ON k.id = c.class_id AND k.archived_at IS NULL WHERE c.code = upper(btrim(p_code)) AND c.revoked_at IS NULL AND c.expires_at > now())
$$;--> statement-breakpoint

-- ============================================================ Fermer son compte. Effacement par la tâche planifiée, 30 jours au plus.
CREATE FUNCTION app.fermer_mon_compte() RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE moi uuid := app.adulte_actif(); fin timestamptz := now() + interval '30 days';
BEGIN
  IF moi IS NULL OR EXISTS (SELECT 1 FROM staff_roles s WHERE s.user_id = moi AND s.revoked_at IS NULL) THEN RETURN NULL; END IF;
  -- Un enfant sans autre parent et sans école part avec le compte.
  UPDATE students s SET erase_by = fin, updated_at = now() WHERE s.erase_by IS NULL AND s.origin = 'famille'
    AND EXISTS (SELECT 1 FROM guardianships g WHERE g.student_id = s.id AND g.user_id = moi)
    AND NOT EXISTS (SELECT 1 FROM guardianships g WHERE g.student_id = s.id AND g.user_id <> moi)
    AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.left_at IS NULL);
  INSERT INTO data_requests (kind, requested_by, due_at) VALUES ('suppression', moi, fin);
  UPDATE users u SET status = 'ferme', erase_by = fin, updated_at = now() WHERE u.id = moi;
  DELETE FROM sessions x WHERE x.user_id = moi;
  DELETE FROM family_devices x WHERE x.user_id = moi;
  RETURN fin;
END $$;--> statement-breakpoint

-- ============================================================ Nettoyage de nuit
CREATE FUNCTION app.purger_acces() RETURNS TABLE (liens bigint, sessions_finies bigint, appareils bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a bigint; b bigint; c bigint;
BEGIN
  IF NOT app.systeme() THEN RAISE EXCEPTION 'Réservé aux tâches planifiées' USING ERRCODE = 'insufficient_privilege'; END IF;
  DELETE FROM verifications WHERE expires_at < now(); GET DIAGNOSTICS a = ROW_COUNT;
  DELETE FROM sessions x WHERE x.expires_at < now() OR x.last_active_at < now() - interval '7 days'; GET DIAGNOSTICS b = ROW_COUNT;
  DELETE FROM family_devices WHERE expires_at < now();
  DELETE FROM known_devices WHERE last_seen_at < now() - interval '13 months'; GET DIAGNOSTICS c = ROW_COUNT;
  RETURN QUERY SELECT a, b, c;
END $$;--> statement-breakpoint

-- ============================================================ Alertes et arrêt général
CREATE FUNCTION connexion.courriels_administration() RETURNS TABLE (utilisateur uuid, courriel text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.email FROM users u JOIN staff_roles s ON s.user_id = u.id AND s.role = 'administration' AND s.revoked_at IS NULL WHERE u.status = 'actif'
$$;--> statement-breakpoint
CREATE FUNCTION connexion.fermer_tout() RETURNS TABLE (adultes bigint, eleves bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a bigint; b bigint;
BEGIN
  DELETE FROM sessions; GET DIAGNOSTICS a = ROW_COUNT;
  UPDATE student_sessions SET revoked_at = now() WHERE revoked_at IS NULL AND expires_at > now(); GET DIAGNOSTICS b = ROW_COUNT;
  DELETE FROM family_devices;
  RETURN QUERY SELECT a, b;
END $$;--> statement-breakpoint

GRANT CREATE ON SCHEMA app, connexion TO architect_interne;--> statement-breakpoint
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS nom FROM pg_proc p JOIN pg_roles r ON r.oid = p.proowner WHERE p.pronamespace IN ('app'::regnamespace, 'connexion'::regnamespace) AND p.prosecdef AND r.rolname <> 'architect_interne' LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO architect_interne', f.nom);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f.nom);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO architect_interne, %I', f.nom, CASE WHEN f.nom::text LIKE 'connexion.%' THEN 'architect_auth' ELSE 'architect_app' END);
  END LOOP;
END $$;--> statement-breakpoint
REVOKE CREATE ON SCHEMA app, connexion FROM architect_interne;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.compter_essai(text, text, int, interval, interval, interval) TO architect_auth;
