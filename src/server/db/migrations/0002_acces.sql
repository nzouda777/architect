-- Accès : fonctions de contrôle, RLS activée et forcée, droits, règles tenues par des déclencheurs.
-- Lecture : une table sans règle pour un acteur ne lui rend aucune ligne.

-- ============================================================ 1. Fonctions de contrôle
-- Elles appartiennent à architect_interne, qui lit seulement les tables nécessaires. Elles évitent les règles qui
-- s'appellent en boucle, et s'évaluent une seule fois par requête grâce à `(select …)`.

CREATE FUNCTION app.adulte_actif() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id FROM users u WHERE u.id = app.utilisateur() AND u.status = 'actif'
$$;--> statement-breakpoint
CREATE FUNCTION app.mes_classes() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(ct.class_id), '{}') FROM class_teachers ct
  WHERE app.acteur() = 'adulte' AND app.espace() = 'enseignant' AND ct.user_id = app.adulte_actif()
$$;--> statement-breakpoint
CREATE FUNCTION app.mes_eleves() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(DISTINCT e.student_id), '{}') FROM enrollments e
  WHERE e.class_id = ANY (app.mes_classes()) AND e.left_at IS NULL
$$;--> statement-breakpoint
-- Dernier accord d'un élève pour une portée. Sans réponse : faux.
CREATE FUNCTION app.accord(p_eleve uuid, p_portee text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce((SELECT c.granted FROM consents c WHERE c.student_id = p_eleve AND c.scope = p_portee ORDER BY c.signed_at DESC, c.id DESC LIMIT 1), false)
$$;--> statement-breakpoint
-- Élèves dont le parent accepte de montrer les progrès à l'enseignant.
CREATE FUNCTION app.mes_eleves_partage() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(x), '{}') FROM unnest(app.mes_eleves()) x WHERE app.accord(x, 'partage')
$$;--> statement-breakpoint
CREATE FUNCTION app.mes_enfants() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(g.student_id), '{}') FROM guardianships g
  WHERE app.acteur() = 'adulte' AND app.espace() = 'famille' AND g.user_id = app.adulte_actif()
$$;--> statement-breakpoint
CREATE FUNCTION app.mes_ecoles() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(m.school_id), '{}') FROM memberships m
  WHERE app.acteur() = 'adulte' AND app.espace() = 'ecole' AND m.user_id = app.adulte_actif() AND m.role = 'direction' AND m.status = 'actif'
$$;--> statement-breakpoint
CREATE FUNCTION app.mes_ecoles_membre() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(DISTINCT m.school_id), '{}') FROM memberships m
  WHERE app.acteur() = 'adulte' AND m.user_id = app.adulte_actif() AND m.status = 'actif'
$$;--> statement-breakpoint
-- Classes d'un élève connecté, ou des enfants d'un parent connecté.
CREATE FUNCTION app.classes_suivies() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(DISTINCT e.class_id), '{}') FROM enrollments e
  WHERE e.left_at IS NULL AND (e.student_id = app.eleve() OR e.student_id = ANY (app.mes_enfants()))
$$;--> statement-breakpoint
CREATE FUNCTION app.classes_de_mon_ecole() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(c.id), '{}') FROM classes c WHERE c.school_id = ANY (app.mes_ecoles())
$$;--> statement-breakpoint
CREATE FUNCTION app.equipes_de_l_eleve() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(tm.team_id), '{}') FROM team_members tm WHERE tm.student_id = app.eleve()
$$;--> statement-breakpoint
CREATE FUNCTION app.membres_de_mon_ecole() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(DISTINCT m.user_id), '{}') FROM memberships m WHERE m.school_id = ANY (app.mes_ecoles())
$$;--> statement-breakpoint
-- Parents de mes élèves, enseignants de mes enfants et second parent : le nom, jamais le courriel.
CREATE FUNCTION app.adultes_proches() RETURNS TABLE (id uuid, nom text, nom_affiche text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.name, u.display_name FROM users u WHERE u.id IN (
    SELECT g.user_id FROM guardianships g WHERE g.student_id = ANY (app.mes_eleves()) OR g.student_id = ANY (app.mes_enfants())
    UNION ALL SELECT ct.user_id FROM class_teachers ct JOIN enrollments e ON e.class_id = ct.class_id AND e.left_at IS NULL WHERE e.student_id = ANY (app.mes_enfants()))
$$;--> statement-breakpoint
-- Ce que l'élève voit de sa classe : le nom affiché de l'enseignant et le nombre d'élèves, aucun autre prénom.
CREATE FUNCTION app.classes_de_l_eleve() RETURNS TABLE (id uuid, nom text, enseignant text, eleves bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, c.name, (SELECT u.display_name FROM class_teachers ct JOIN users u ON u.id = ct.user_id WHERE ct.class_id = c.id ORDER BY ct.created_at LIMIT 1),
    (SELECT count(*) FROM enrollments e WHERE e.class_id = c.id AND e.left_at IS NULL)
  FROM classes c WHERE app.eleve() IS NOT NULL AND c.id = ANY (app.classes_suivies()) AND c.archived_at IS NULL
$$;--> statement-breakpoint
CREATE FUNCTION app.fil_signale(p_fil uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM reports r WHERE r.target_kind = 'fil' AND r.target_id = p_fil AND r.status = 'ouvert')
$$;--> statement-breakpoint
CREATE FUNCTION app.equipe(VARIADIC p_roles text[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT app.acteur() = 'equipe' AND EXISTS (
    SELECT 1 FROM staff_roles s JOIN users u ON u.id = s.user_id AND u.status = 'actif'
    WHERE s.user_id = app.utilisateur() AND s.revoked_at IS NULL AND s.role = ANY (p_roles))
$$;--> statement-breakpoint
-- Le seul élève que l'équipe peut voir : celui du dossier ouvert, avec un motif.
CREATE FUNCTION app.dossier() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN app.motif() IS NOT NULL AND app.equipe('administration', 'support') THEN nullif(current_setting('app.dossier', true), '')::uuid END
$$;--> statement-breakpoint
CREATE FUNCTION app.mes_clients() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(b.id), '{}') FROM billing_customers b
  WHERE (app.acteur() = 'adulte' AND b.user_id = app.adulte_actif()) OR b.school_id = ANY (app.mes_ecoles())
$$;--> statement-breakpoint
CREATE FUNCTION app.classe_creee_par_moi(p_classe uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM classes c WHERE c.id = p_classe AND c.created_by = app.adulte_actif())
$$;--> statement-breakpoint
-- Inscrire un élève dans une classe : seulement un élève que j'ai créé ou qui est déjà le mien.
CREATE FUNCTION app.eleve_rattachable(p_eleve uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT p_eleve = ANY (app.mes_eleves()) OR EXISTS (
    SELECT 1 FROM students s WHERE s.id = p_eleve AND s.created_by = app.adulte_actif()
      AND s.origin = CASE app.espace() WHEN 'enseignant' THEN 'classe' WHEN 'ecole' THEN 'import' END)
$$;--> statement-breakpoint
-- Se déclarer parent : seulement d'un enfant créé depuis l'espace famille, et sans autre parent.
CREATE FUNCTION app.enfant_cree_par_moi(p_eleve uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT app.espace() = 'famille' AND EXISTS (SELECT 1 FROM students s WHERE s.id = p_eleve AND s.created_by = app.adulte_actif() AND s.origin = 'famille')
    AND NOT EXISTS (SELECT 1 FROM guardianships g WHERE g.student_id = p_eleve)
$$;--> statement-breakpoint
CREATE FUNCTION app.jeu_a_moi(p_jeu uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM games g WHERE g.id = p_jeu AND g.owner_id = app.adulte_actif())
$$;--> statement-breakpoint
CREATE FUNCTION app.parent_de(p_parent uuid, p_eleve uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM guardianships g WHERE g.user_id = p_parent AND g.student_id = p_eleve)
$$;--> statement-breakpoint
CREATE FUNCTION app.enseigne(p_enseignant uuid, p_classe uuid, p_eleve uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM class_teachers ct WHERE ct.user_id = p_enseignant AND ct.class_id = p_classe)
    AND EXISTS (SELECT 1 FROM enrollments e WHERE e.class_id = p_classe AND e.student_id = p_eleve AND e.left_at IS NULL)
$$;--> statement-breakpoint
CREATE FUNCTION app.ligues_de_mes_classes() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(l.id), '{}') FROM leagues l JOIN tournaments t ON t.id = l.tournament_id WHERE t.class_id = ANY (app.mes_classes())
$$;--> statement-breakpoint
CREATE FUNCTION app.version_accord() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT id FROM consent_versions ORDER BY version DESC LIMIT 1
$$;--> statement-breakpoint

-- ============================================================ 2. RLS activée et forcée partout
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END $$;--> statement-breakpoint

-- ============================================================ 3. Droits de architect_app
-- Accord table par table. Une nouvelle table n'est lisible par personne tant qu'une migration ne le dit pas.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  memberships, staff_roles, invitations, user_settings, integrations,
  schools, school_domains, classes, class_teachers, class_codes, enrollments, class_groups, class_group_members, teacher_notes,
  students, student_settings, guardianships, play_limits, consent_requests, imports, import_rows,
  courses, course_files, course_sentences, lessons, games, game_versions, game_items, library_items, exports,
  assignments, assignment_targets, lesson_reads, teams, team_members, skill_progress, skill_history, student_insights, play_time,
  plan_items, board_sessions, weekly_reports, student_badges, titles, tournaments, leagues, tournament_entries,
  threads, notifications, announcements, email_domain_rules, network_blocks, trusted_networks, metrics_daily, service_checks, service_incidents,
  game_templates, game_template_versions, team_phrases, house_catalog, badges, platform_settings, job_runs, email_log
TO architect_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON
  attempts, submissions, feedback, messages, support_tickets, support_messages, reports, appeals,
  billing_customers, subscriptions, licences, invoices, refunds, stripe_events, quotes, ai_jobs, security_alerts, data_requests, skills
TO architect_app;--> statement-breakpoint
-- Ajout seulement.
GRANT SELECT, INSERT ON school_followups, consents, consent_versions, audit_log, auth_events, brick_ledger, attempt_events, team_messages, reviews, ai_usage, help_votes TO architect_app;--> statement-breakpoint
-- Écrit seulement par une fonction.
GRANT SELECT ON usage_counters TO architect_app;--> statement-breakpoint
GRANT SELECT, UPDATE, DELETE ON house_items TO architect_app;--> statement-breakpoint
-- Origine et créateur d'un élève ne changent jamais : ils décident qui peut se déclarer parent.
REVOKE UPDATE ON students, notifications FROM architect_app;--> statement-breakpoint
GRANT UPDATE (first_name, last_initial, grade, school_id, pseudo, avatar, last_active_at, erase_by, updated_at) ON students TO architect_app;--> statement-breakpoint
GRANT UPDATE (read_at) ON notifications TO architect_app;--> statement-breakpoint
-- Compte : ni courriel, ni double vérification modifiables par l'application. Better Auth le fait avec architect_auth.
GRANT SELECT ON users TO architect_app;--> statement-breakpoint
GRANT UPDATE (name, display_name, locale, status, last_seen_at, erase_by, updated_at) ON users TO architect_app;--> statement-breakpoint
-- Appareils connectés, sans jeton ni adresse. Les tables accounts, verifications et two_factor sont fermées.
GRANT SELECT (id, user_id, expires_at, created_at, updated_at, device_label, region), DELETE ON sessions TO architect_app;--> statement-breakpoint
-- Empreintes d'élève : l'application peut les remplacer, jamais les lire.
GRANT SELECT (student_id, card_issued_at, failed_image_count, image_locked_at, updated_at), INSERT, UPDATE ON student_credentials TO architect_app;--> statement-breakpoint
GRANT SELECT (id, student_id, method, expires_at, last_seen_at, revoked_at, created_at), UPDATE (revoked_at) ON student_sessions TO architect_app;--> statement-breakpoint

-- ============================================================ 4. Droits de architect_auth (avant toute identité)
GRANT SELECT, INSERT, UPDATE ON users TO architect_auth;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts, sessions, verifications, two_factor, auth_rate_limits TO architect_auth;--> statement-breakpoint
GRANT INSERT ON auth_events TO architect_auth;--> statement-breakpoint
GRANT SELECT ON email_domain_rules, network_blocks, trusted_networks, school_domains TO architect_auth;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'accounts', 'sessions', 'verifications', 'two_factor', 'auth_rate_limits'] LOOP
    EXECUTE format('CREATE POLICY auth_tout ON public.%I TO architect_auth USING (true) WITH CHECK (true)', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['email_domain_rules', 'network_blocks', 'trusted_networks', 'school_domains'] LOOP
    EXECUTE format('CREATE POLICY auth_lit ON public.%I FOR SELECT TO architect_auth USING (true)', t);
  END LOOP;
END $$;--> statement-breakpoint
CREATE POLICY auth_ajoute ON auth_events FOR INSERT TO architect_auth WITH CHECK (true);--> statement-breakpoint

-- ============================================================ 5. Droits de architect_interne (corps des fonctions)
DO $$
DECLARE t text; droits text;
BEGIN
  FOR t, droits IN SELECT * FROM (VALUES
    ('users', 'SELECT, DELETE'), ('memberships', 'SELECT, INSERT, UPDATE'), ('staff_roles', 'SELECT, INSERT, UPDATE'), ('invitations', 'SELECT, UPDATE'),
    ('schools', 'SELECT'), ('licences', 'SELECT'), ('classes', 'SELECT'), ('class_teachers', 'SELECT'), ('class_codes', 'SELECT'), ('enrollments', 'SELECT, INSERT, UPDATE'),
    ('students', 'SELECT, UPDATE, DELETE'), ('student_credentials', 'SELECT, UPDATE'), ('student_sessions', 'SELECT, INSERT, UPDATE, DELETE'),
    ('guardianships', 'SELECT, INSERT, UPDATE'), ('consent_versions', 'SELECT'), ('consent_requests', 'SELECT, UPDATE'), ('consents', 'SELECT, INSERT'),
    ('games', 'SELECT'), ('assignments', 'SELECT'), ('assignment_targets', 'SELECT, UPDATE'), ('attempts', 'SELECT'), ('teams', 'SELECT'), ('team_members', 'SELECT'),
    ('skill_progress', 'SELECT'), ('play_time', 'SELECT'), ('house_catalog', 'SELECT'), ('house_items', 'SELECT, INSERT'), ('brick_ledger', 'SELECT, INSERT'),
    ('tournaments', 'SELECT'), ('leagues', 'SELECT'), ('tournament_entries', 'SELECT, INSERT'), ('billing_customers', 'SELECT'),
    ('usage_counters', 'SELECT, INSERT, UPDATE'), ('rate_limits', 'SELECT, INSERT, UPDATE, DELETE'), ('auth_events', 'SELECT, DELETE'),
    ('audit_log', 'INSERT'), ('notifications', 'INSERT'), ('data_requests', 'SELECT'), ('reports', 'SELECT')
  ) v(a, b) LOOP
    EXECUTE format('GRANT %s ON public.%I TO architect_interne', droits, t);
    EXECUTE format('CREATE POLICY interne ON public.%I TO architect_interne USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;--> statement-breakpoint

-- ============================================================ 6. Tâches du serveur (avecSysteme)
-- Exclues : notes privées, messages, copies d'élève, empreintes, sessions, comptes. Un robot n'a pas à les lire.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'memberships', 'invitations', 'schools', 'school_domains', 'classes', 'class_teachers', 'class_codes', 'enrollments', 'students',
    'guardianships', 'play_limits', 'consent_requests', 'imports', 'import_rows', 'courses', 'course_files', 'course_sentences', 'lessons',
    'games', 'game_versions', 'game_items', 'library_items', 'exports', 'assignments', 'assignment_targets', 'attempts', 'skill_progress',
    'skill_history', 'student_insights', 'play_time', 'weekly_reports', 'student_badges', 'titles', 'tournaments', 'leagues', 'tournament_entries',
    'notifications', 'announcements', 'support_tickets', 'support_messages', 'billing_customers', 'subscriptions', 'licences', 'invoices', 'refunds',
    'stripe_events', 'quotes', 'ai_jobs', 'email_domain_rules', 'network_blocks', 'trusted_networks', 'security_alerts', 'data_requests',
    'platform_settings', 'metrics_daily', 'service_checks', 'service_incidents', 'job_runs', 'email_log', 'user_settings'
  ] LOOP
    EXECUTE format('CREATE POLICY systeme ON public.%I TO architect_app USING ((SELECT app.systeme())) WITH CHECK ((SELECT app.systeme()))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['users', 'attempt_events', 'consents', 'brick_ledger', 'usage_counters', 'auth_events', 'audit_log', 'ai_usage', 'help_votes', 'reports'] LOOP
    EXECUTE format('CREATE POLICY systeme_lit ON public.%I FOR SELECT TO architect_app USING ((SELECT app.systeme()))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['brick_ledger', 'auth_events', 'audit_log', 'ai_usage', 'help_votes'] LOOP
    EXECUTE format('CREATE POLICY systeme_ajoute ON public.%I FOR INSERT TO architect_app WITH CHECK ((SELECT app.systeme()))', t);
  END LOOP;
END $$;--> statement-breakpoint

-- ============================================================ 7. Tables de référence : lecture ouverte, aucune donnée de personne
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['skills', 'game_templates', 'game_template_versions', 'team_phrases', 'house_catalog', 'badges', 'consent_versions', 'service_checks', 'service_incidents'] LOOP
    EXECUTE format('CREATE POLICY reference_lit ON public.%I FOR SELECT TO architect_app USING (true)', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['skills', 'game_templates', 'game_template_versions', 'team_phrases', 'house_catalog', 'badges', 'consent_versions'] LOOP
    EXECUTE format('CREATE POLICY equipe_ajoute ON public.%I FOR INSERT TO architect_app WITH CHECK ((SELECT app.equipe(''administration'')))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['skills', 'game_templates', 'game_template_versions', 'team_phrases', 'house_catalog', 'badges'] LOOP
    EXECUTE format('CREATE POLICY equipe_modifie ON public.%I FOR UPDATE TO architect_app USING ((SELECT app.equipe(''administration'')))', t);
  END LOOP;
END $$;--> statement-breakpoint
-- Bandeau en cours : visible même sans compte.
CREATE POLICY annonce_lit ON announcements FOR SELECT TO architect_app USING (status = 'programmee' AND now() BETWEEN starts_at AND ends_at);--> statement-breakpoint
CREATE POLICY equipe ON announcements TO architect_app USING ((SELECT app.equipe('administration'))) WITH CHECK ((SELECT app.equipe('administration')));--> statement-breakpoint

-- ============================================================ 8. Identité
CREATE POLICY soi_lit ON users FOR SELECT TO architect_app USING (id = (SELECT app.utilisateur()));--> statement-breakpoint
-- Les proches passent par app.adultes_proches(), sans courriel.
CREATE POLICY ecole_lit ON users FOR SELECT TO architect_app USING (id = ANY ((SELECT app.membres_de_mon_ecole())::uuid[]));--> statement-breakpoint
CREATE POLICY equipe_lit ON users FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support', 'finance', 'relecture')));--> statement-breakpoint
-- Un compte suspendu ne se rétablit pas lui-même.
CREATE POLICY soi_modifie ON users FOR UPDATE TO architect_app USING (id = (SELECT app.adulte_actif())) WITH CHECK (status = 'actif');--> statement-breakpoint
CREATE POLICY equipe_modifie ON users FOR UPDATE TO architect_app USING ((SELECT app.equipe('administration', 'support')) AND id <> (SELECT app.utilisateur()));--> statement-breakpoint

CREATE POLICY soi ON sessions TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe ON sessions TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint

CREATE POLICY soi_lit ON memberships FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY ecole_lit ON memberships FOR SELECT TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]));--> statement-breakpoint
CREATE POLICY ecole_modifie ON memberships FOR UPDATE TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]) AND user_id <> (SELECT app.utilisateur())) WITH CHECK (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]));--> statement-breakpoint
CREATE POLICY equipe_lit ON memberships FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support', 'finance')));--> statement-breakpoint
CREATE POLICY equipe_modifie ON memberships FOR UPDATE TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint

CREATE POLICY soi_lit ON staff_roles FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
-- Personne ne se donne un rôle à soi-même.
CREATE POLICY equipe_lit ON staff_roles FOR SELECT TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY equipe_ajoute ON staff_roles FOR INSERT TO architect_app WITH CHECK ((SELECT app.equipe('administration')) AND user_id <> (SELECT app.utilisateur()) AND granted_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe_modifie ON staff_roles FOR UPDATE TO architect_app USING ((SELECT app.equipe('administration')) AND user_id <> (SELECT app.utilisateur()));--> statement-breakpoint

CREATE POLICY ecole ON invitations TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles())::uuid[])) WITH CHECK (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]) AND kind IN ('enseignant', 'direction') AND invited_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY parent ON invitations TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[])) WITH CHECK (student_id = ANY ((SELECT app.mes_enfants())::uuid[]) AND kind = 'parent' AND invited_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe ON invitations TO architect_app USING ((SELECT app.equipe('administration'))) WITH CHECK ((SELECT app.equipe('administration')) AND invited_by = (SELECT app.utilisateur()));--> statement-breakpoint

CREATE POLICY soi ON user_settings TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY soi ON integrations TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint

-- ============================================================ 9. École et classes
CREATE POLICY membre_lit ON schools FOR SELECT TO architect_app USING (id = ANY ((SELECT app.mes_ecoles_membre())::uuid[]));--> statement-breakpoint
CREATE POLICY ecole_modifie ON schools FOR UPDATE TO architect_app USING (id = ANY ((SELECT app.mes_ecoles())::uuid[]));--> statement-breakpoint
CREATE POLICY equipe_lit ON schools FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support', 'finance')));--> statement-breakpoint
CREATE POLICY equipe_ajoute ON schools FOR INSERT TO architect_app WITH CHECK ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY equipe_modifie ON schools FOR UPDATE TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY equipe_lit ON school_followups FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support', 'finance')));--> statement-breakpoint
CREATE POLICY equipe_ajoute ON school_followups FOR INSERT TO architect_app WITH CHECK ((SELECT app.equipe('administration', 'support')) AND created_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe ON school_domains TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint

CREATE POLICY enseignant_lit ON classes FOR SELECT TO architect_app USING (id = ANY ((SELECT app.mes_classes())::uuid[]) OR ((SELECT app.espace()) = 'enseignant' AND created_by = (SELECT app.adulte_actif())));--> statement-breakpoint
CREATE POLICY enseignant_ajoute ON classes FOR INSERT TO architect_app WITH CHECK ((SELECT app.espace()) = 'enseignant' AND created_by = (SELECT app.adulte_actif()) AND (school_id IS NULL OR school_id = ANY ((SELECT app.mes_ecoles_membre())::uuid[])));--> statement-breakpoint
CREATE POLICY enseignant_modifie ON classes FOR UPDATE TO architect_app USING (id = ANY ((SELECT app.mes_classes())::uuid[])) WITH CHECK (id = ANY ((SELECT app.mes_classes())::uuid[]) AND (school_id IS NULL OR school_id = ANY ((SELECT app.mes_ecoles_membre())::uuid[])));--> statement-breakpoint
CREATE POLICY suivi_lit ON classes FOR SELECT TO architect_app USING (id = ANY ((SELECT app.classes_suivies())::uuid[]));--> statement-breakpoint
CREATE POLICY ecole ON classes TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]));--> statement-breakpoint
CREATE POLICY equipe_lit ON classes FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint

CREATE POLICY enseignant_lit ON class_teachers FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_ajoute ON class_teachers FOR INSERT TO architect_app WITH CHECK ((SELECT app.espace()) = 'enseignant' AND user_id = (SELECT app.adulte_actif()) AND app.classe_creee_par_moi(class_id));--> statement-breakpoint
CREATE POLICY suivi_lit ON class_teachers FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.classes_suivies())::uuid[]));--> statement-breakpoint
CREATE POLICY ecole ON class_teachers TO architect_app USING (class_id = ANY ((SELECT app.classes_de_mon_ecole())::uuid[])) WITH CHECK (class_id = ANY ((SELECT app.classes_de_mon_ecole())::uuid[]) AND user_id = ANY ((SELECT app.membres_de_mon_ecole())::uuid[]));--> statement-breakpoint

CREATE POLICY enseignant ON class_codes TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant ON class_groups TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant ON class_group_members TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint

CREATE POLICY enseignant_lit ON enrollments FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_ajoute ON enrollments FOR INSERT TO architect_app WITH CHECK (class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND app.eleve_rattachable(student_id));--> statement-breakpoint
CREATE POLICY enseignant_modifie ON enrollments FOR UPDATE TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[])) WITH CHECK (class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND app.eleve_rattachable(student_id));--> statement-breakpoint
CREATE POLICY ecole_ajoute ON enrollments FOR INSERT TO architect_app WITH CHECK (class_id = ANY ((SELECT app.classes_de_mon_ecole())::uuid[]) AND app.eleve_rattachable(student_id));--> statement-breakpoint
CREATE POLICY eleve_lit ON enrollments FOR SELECT TO architect_app USING (student_id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY parent_lit ON enrollments FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY dossier_lit ON enrollments FOR SELECT TO architect_app USING (student_id = (SELECT app.dossier()));--> statement-breakpoint

CREATE POLICY ecole ON imports TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]));--> statement-breakpoint
CREATE POLICY ecole ON import_rows TO architect_app USING (EXISTS (SELECT 1 FROM imports i WHERE i.id = import_id AND i.school_id = ANY ((SELECT app.mes_ecoles())::uuid[])));--> statement-breakpoint

-- ============================================================ 10. Élève
-- L'école (direction) n'a pas de règle de lecture ici : elle a des comptes, par app.ecole_synthese() et app.ecole_rapport().
CREATE POLICY eleve_lit ON students FOR SELECT TO architect_app USING (id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY enseignant_lit ON students FOR SELECT TO architect_app USING (id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY parent_lit ON students FOR SELECT TO architect_app USING (id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY dossier_lit ON students FOR SELECT TO architect_app USING (id = (SELECT app.dossier()));--> statement-breakpoint
CREATE POLICY adulte_ajoute ON students FOR INSERT TO architect_app WITH CHECK (
  created_by = (SELECT app.adulte_actif())
  AND origin = CASE (SELECT app.espace()) WHEN 'enseignant' THEN 'classe' WHEN 'famille' THEN 'famille' WHEN 'ecole' THEN 'import' END
  AND (school_id IS NULL OR school_id = ANY ((SELECT app.mes_ecoles_membre())::uuid[])));--> statement-breakpoint
CREATE POLICY eleve_modifie ON students FOR UPDATE TO architect_app USING (id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY enseignant_modifie ON students FOR UPDATE TO architect_app USING (id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY parent_modifie ON students FOR UPDATE TO architect_app USING (id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  -- Lu par l'élève et ses parents, avec le dossier pour l'équipe.
  FOREACH t IN ARRAY ARRAY['play_limits', 'student_settings', 'house_items', 'brick_ledger', 'student_badges', 'titles', 'attempts', 'assignment_targets',
    'skill_progress', 'skill_history', 'play_time', 'submissions', 'lesson_reads', 'tournament_entries'] LOOP
    EXECUTE format('CREATE POLICY eleve_lit ON public.%I FOR SELECT TO architect_app USING (student_id = (SELECT app.eleve()))', t);
    EXECUTE format('CREATE POLICY parent_lit ON public.%I FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]))', t);
    EXECUTE format('CREATE POLICY dossier_lit ON public.%I FOR SELECT TO architect_app USING (student_id = (SELECT app.dossier()))', t);
  END LOOP;
  -- Progrès faits en classe, si le parent accepte le partage. Une ligne de la maison n'a pas de classe : elle ne passe jamais.
  FOREACH t IN ARRAY ARRAY['attempts', 'skill_progress', 'skill_history', 'play_time'] LOOP
    EXECUTE format('CREATE POLICY enseignant_lit ON public.%I FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND student_id = ANY ((SELECT app.mes_eleves_partage())::uuid[]))', t);
  END LOOP;
END $$;--> statement-breakpoint

CREATE POLICY soi_ajoute ON student_settings FOR INSERT TO architect_app WITH CHECK (student_id = (SELECT app.eleve()) OR student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY soi_modifie ON student_settings FOR UPDATE TO architect_app USING (student_id = (SELECT app.eleve()) OR student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY parent_ajoute ON play_limits FOR INSERT TO architect_app WITH CHECK (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY parent_modifie ON play_limits FOR UPDATE TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint

CREATE POLICY enseignant ON student_credentials TO architect_app USING (student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY parent ON student_credentials TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant ON student_sessions TO architect_app USING (student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY parent ON student_sessions TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint

-- Note privée : son auteur, dans l'espace enseignant. Ni l'école, ni le parent, ni l'équipe, ni une tâche.
CREATE POLICY auteur ON teacher_notes TO architect_app USING ((SELECT app.espace()) = 'enseignant' AND author_id = (SELECT app.adulte_actif())) WITH CHECK ((SELECT app.espace()) = 'enseignant' AND author_id = (SELECT app.adulte_actif()) AND student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint

CREATE POLICY soi_lit ON guardianships FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()) OR student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_lit ON guardianships FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY equipe_lit ON guardianships FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint
CREATE POLICY parent_ajoute ON guardianships FOR INSERT TO architect_app WITH CHECK (user_id = (SELECT app.adulte_actif()) AND app.enfant_cree_par_moi(student_id));--> statement-breakpoint

CREATE POLICY enseignant ON consent_requests TO architect_app USING (student_id = ANY ((SELECT app.mes_eleves())::uuid[])) WITH CHECK (student_id = ANY ((SELECT app.mes_eleves())::uuid[]) AND requested_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY parent_lit ON consent_requests FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY parent_lit ON consents FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_lit ON consents FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY dossier_lit ON consents FOR SELECT TO architect_app USING (student_id = (SELECT app.dossier()));--> statement-breakpoint
CREATE POLICY parent_ajoute ON consents FOR INSERT TO architect_app WITH CHECK (student_id = ANY ((SELECT app.mes_enfants())::uuid[]) AND signer_user_id = (SELECT app.utilisateur()));--> statement-breakpoint

-- ============================================================ 11. Contenu
CREATE POLICY auteur ON courses TO architect_app USING (owner_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe_lit ON courses FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'relecture')));--> statement-breakpoint
CREATE POLICY cours ON course_files TO architect_app USING (EXISTS (SELECT 1 FROM courses c WHERE c.id = course_id AND c.owner_id = (SELECT app.utilisateur())));--> statement-breakpoint
CREATE POLICY cours ON course_sentences TO architect_app USING (EXISTS (SELECT 1 FROM courses c WHERE c.id = course_id AND c.owner_id = (SELECT app.utilisateur())));--> statement-breakpoint
CREATE POLICY equipe_lit ON course_sentences FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'relecture')));--> statement-breakpoint

CREATE POLICY auteur ON lessons TO architect_app USING (owner_id = (SELECT app.adulte_actif())) WITH CHECK (owner_id = (SELECT app.adulte_actif()) AND (class_id IS NULL OR class_id = ANY ((SELECT app.mes_classes())::uuid[])));--> statement-breakpoint
CREATE POLICY enseignant_lit ON lessons FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY suivi_lit ON lessons FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.classes_suivies())::uuid[]) AND status IN ('visible', 'terminee'));--> statement-breakpoint
CREATE POLICY architect_lit ON lessons FOR SELECT TO architect_app USING ((SELECT app.acteur()) IS NOT NULL AND owner_id IS NULL AND class_id IS NULL AND status = 'visible');--> statement-breakpoint
CREATE POLICY equipe ON lessons TO architect_app USING ((SELECT app.equipe('administration', 'relecture')) AND owner_id IS NULL);--> statement-breakpoint

CREATE POLICY auteur ON games TO architect_app USING (owner_id = (SELECT app.adulte_actif()));--> statement-breakpoint
CREATE POLICY ouvert_lit ON games FOR SELECT TO architect_app USING ((SELECT app.acteur()) IS NOT NULL AND status = 'pret' AND (
  owner_id IS NULL
  OR EXISTS (SELECT 1 FROM library_items li WHERE li.game_id = games.id AND li.status = 'publie')
  OR EXISTS (SELECT 1 FROM assignments a WHERE a.game_id = games.id)
  OR EXISTS (SELECT 1 FROM tournaments t WHERE t.game_id = games.id)));--> statement-breakpoint
CREATE POLICY equipe_lit ON games FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'relecture')));--> statement-breakpoint
CREATE POLICY equipe_ecrit ON games TO architect_app USING ((SELECT app.equipe('administration', 'relecture')) AND owner_id IS NULL);--> statement-breakpoint
CREATE POLICY jeu_lit ON game_versions FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM games g WHERE g.id = game_id));--> statement-breakpoint
CREATE POLICY auteur ON game_versions TO architect_app USING (EXISTS (SELECT 1 FROM games g WHERE g.id = game_id AND (g.owner_id = (SELECT app.adulte_actif()) OR (g.owner_id IS NULL AND (SELECT app.equipe('administration', 'relecture'))))));--> statement-breakpoint
CREATE POLICY jeu_lit ON game_items FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM game_versions v WHERE v.id = game_version_id));--> statement-breakpoint
CREATE POLICY auteur ON game_items TO architect_app USING (EXISTS (SELECT 1 FROM game_versions v JOIN games g ON g.id = v.game_id WHERE v.id = game_version_id AND (g.owner_id = (SELECT app.adulte_actif()) OR (g.owner_id IS NULL AND (SELECT app.equipe('administration', 'relecture'))))));--> statement-breakpoint

CREATE POLICY publie_lit ON library_items FOR SELECT TO architect_app USING ((SELECT app.acteur()) IS NOT NULL AND status = 'publie');--> statement-breakpoint
CREATE POLICY auteur_lit ON library_items FOR SELECT TO architect_app USING (shared_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY auteur_ajoute ON library_items FOR INSERT TO architect_app WITH CHECK (shared_by = (SELECT app.adulte_actif()) AND status = 'en_attente' AND app.jeu_a_moi(game_id));--> statement-breakpoint
CREATE POLICY auteur_modifie ON library_items FOR UPDATE TO architect_app USING (shared_by = (SELECT app.adulte_actif())) WITH CHECK (status IN ('en_attente', 'retire') AND app.jeu_a_moi(game_id));--> statement-breakpoint
CREATE POLICY equipe ON library_items TO architect_app USING ((SELECT app.equipe('administration', 'relecture')));--> statement-breakpoint
CREATE POLICY auteur_lit ON reviews FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM library_items li WHERE li.id = library_item_id AND li.shared_by = (SELECT app.utilisateur())));--> statement-breakpoint
CREATE POLICY equipe_lit ON reviews FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'relecture')));--> statement-breakpoint
CREATE POLICY equipe_ajoute ON reviews FOR INSERT TO architect_app WITH CHECK ((SELECT app.equipe('administration', 'relecture')) AND reviewer_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY soi ON exports TO architect_app USING (user_id = (SELECT app.adulte_actif()));--> statement-breakpoint

-- ============================================================ 12. Travail
CREATE POLICY enseignant ON assignments TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY suivi_lit ON assignments FOR SELECT TO architect_app USING (status IN ('ouvert', 'termine') AND deleted_at IS NULL AND class_id = ANY ((SELECT app.classes_suivies())::uuid[]) AND EXISTS (SELECT 1 FROM assignment_targets x WHERE x.assignment_id = assignments.id));--> statement-breakpoint
CREATE POLICY enseignant ON assignment_targets TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[])) WITH CHECK (class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_lit ON lesson_reads FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_eleves())::uuid[]) AND EXISTS (SELECT 1 FROM lessons l WHERE l.id = lesson_id AND l.class_id = ANY ((SELECT app.mes_classes())::uuid[])));--> statement-breakpoint
CREATE POLICY eleve_ajoute ON lesson_reads FOR INSERT TO architect_app WITH CHECK (student_id = (SELECT app.eleve()) AND EXISTS (SELECT 1 FROM lessons l WHERE l.id = lesson_id));--> statement-breakpoint

CREATE POLICY enseignant ON teams TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY eleve_lit ON teams FOR SELECT TO architect_app USING (id = ANY ((SELECT app.equipes_de_l_eleve())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant ON team_members TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY eleve_lit ON team_members FOR SELECT TO architect_app USING (team_id = ANY ((SELECT app.equipes_de_l_eleve())::uuid[]));--> statement-breakpoint
CREATE POLICY eleve_modifie ON team_members FOR UPDATE TO architect_app USING (student_id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY eleve_lit ON team_messages FOR SELECT TO architect_app USING (team_id = ANY ((SELECT app.equipes_de_l_eleve())::uuid[]));--> statement-breakpoint
CREATE POLICY eleve_ajoute ON team_messages FOR INSERT TO architect_app WITH CHECK (student_id = (SELECT app.eleve()) AND team_id = ANY ((SELECT app.equipes_de_l_eleve())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_lit ON team_messages FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM teams t WHERE t.id = team_id AND t.class_id = ANY ((SELECT app.mes_classes())::uuid[])));--> statement-breakpoint

CREATE POLICY eleve_ajoute ON attempts FOR INSERT TO architect_app WITH CHECK (student_id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY eleve_modifie ON attempts FOR UPDATE TO architect_app USING (student_id = (SELECT app.eleve()));--> statement-breakpoint
-- Vérifier un score de tournoi : sans prénom, l'équipe ne voit qu'un identifiant.
CREATE POLICY equipe_lit ON attempts FOR SELECT TO architect_app USING (context = 'tournoi' AND (SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY equipe_modifie ON attempts FOR UPDATE TO architect_app USING (context = 'tournoi' AND (SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY partie_lit ON attempt_events FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM attempts a WHERE a.id = attempt_id));--> statement-breakpoint
CREATE POLICY eleve_ajoute ON attempt_events FOR INSERT TO architect_app WITH CHECK (EXISTS (SELECT 1 FROM attempts a WHERE a.id = attempt_id AND a.student_id = (SELECT app.eleve()) AND a.status = 'en_cours'));--> statement-breakpoint

CREATE POLICY enseignant_lit ON student_insights FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND student_id = ANY ((SELECT app.mes_eleves_partage())::uuid[]));--> statement-breakpoint
CREATE POLICY dossier_lit ON student_insights FOR SELECT TO architect_app USING (student_id = (SELECT app.dossier()));--> statement-breakpoint

CREATE POLICY eleve_ajoute ON submissions FOR INSERT TO architect_app WITH CHECK (student_id = (SELECT app.eleve()) AND status = 'rendu' AND EXISTS (SELECT 1 FROM assignment_targets x WHERE x.assignment_id = submissions.assignment_id AND x.student_id = submissions.student_id));--> statement-breakpoint
CREATE POLICY enseignant_lit ON submissions FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant_modifie ON submissions FOR UPDATE TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant ON feedback TO architect_app USING (EXISTS (SELECT 1 FROM submissions s WHERE s.id = submission_id AND s.class_id = ANY ((SELECT app.mes_classes())::uuid[]))) WITH CHECK (author_id = (SELECT app.adulte_actif()) AND EXISTS (SELECT 1 FROM submissions s WHERE s.id = submission_id AND s.class_id = ANY ((SELECT app.mes_classes())::uuid[])));--> statement-breakpoint
CREATE POLICY envoye_lit ON feedback FOR SELECT TO architect_app USING (sent_at IS NOT NULL AND EXISTS (SELECT 1 FROM submissions s WHERE s.id = submission_id AND (s.student_id = (SELECT app.eleve()) OR s.student_id = ANY ((SELECT app.mes_enfants())::uuid[]))));--> statement-breakpoint

CREATE POLICY enseignant ON plan_items TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[]));--> statement-breakpoint
CREATE POLICY enseignant ON board_sessions TO architect_app USING (host_id = (SELECT app.adulte_actif())) WITH CHECK (host_id = (SELECT app.adulte_actif()) AND (class_id IS NULL OR class_id = ANY ((SELECT app.mes_classes())::uuid[])));--> statement-breakpoint
CREATE POLICY parent_lit ON weekly_reports FOR SELECT TO architect_app USING (student_id = ANY ((SELECT app.mes_enfants())::uuid[]));--> statement-breakpoint
CREATE POLICY dossier_lit ON weekly_reports FOR SELECT TO architect_app USING (student_id = (SELECT app.dossier()));--> statement-breakpoint

-- ============================================================ 13. Maison et tournois
CREATE POLICY eleve_modifie ON house_items FOR UPDATE TO architect_app USING (student_id = (SELECT app.eleve()));--> statement-breakpoint

CREATE POLICY public_lit ON tournaments FOR SELECT TO architect_app USING ((SELECT app.acteur()) IS NOT NULL AND class_id IS NULL AND status <> 'brouillon');--> statement-breakpoint
CREATE POLICY suivi_lit ON tournaments FOR SELECT TO architect_app USING (class_id = ANY ((SELECT app.classes_suivies())::uuid[]) AND status <> 'brouillon');--> statement-breakpoint
CREATE POLICY enseignant ON tournaments TO architect_app USING (class_id = ANY ((SELECT app.mes_classes())::uuid[])) WITH CHECK (class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND reward = 'badge');--> statement-breakpoint
CREATE POLICY equipe ON tournaments TO architect_app USING ((SELECT app.equipe('administration')) AND class_id IS NULL);--> statement-breakpoint
CREATE POLICY tournoi_lit ON leagues FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM tournaments t WHERE t.id = tournament_id));--> statement-breakpoint
CREATE POLICY tournoi_ajoute ON leagues FOR INSERT TO architect_app WITH CHECK (EXISTS (SELECT 1 FROM tournaments t WHERE t.id = tournament_id AND (t.class_id = ANY ((SELECT app.mes_classes())::uuid[]) OR (t.class_id IS NULL AND (SELECT app.equipe('administration'))))));--> statement-breakpoint
CREATE POLICY enseignant ON tournament_entries TO architect_app USING (league_id = ANY ((SELECT app.ligues_de_mes_classes())::uuid[])) WITH CHECK (league_id = ANY ((SELECT app.ligues_de_mes_classes())::uuid[]) AND student_id = ANY ((SELECT app.mes_eleves())::uuid[]));--> statement-breakpoint
CREATE POLICY eleve_modifie ON tournament_entries FOR UPDATE TO architect_app USING (student_id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY equipe ON tournament_entries TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY soi_lit ON appeals FOR SELECT TO architect_app USING (opened_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY soi_ajoute ON appeals FOR INSERT TO architect_app WITH CHECK (opened_by = (SELECT app.adulte_actif()) AND status = 'ouverte' AND EXISTS (SELECT 1 FROM tournament_entries e WHERE e.id = entry_id));--> statement-breakpoint
CREATE POLICY equipe ON appeals TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint

-- ============================================================ 14. Échanges
CREATE POLICY membre_lit ON threads FOR SELECT TO architect_app USING (
  (teacher_id = (SELECT app.adulte_actif()) AND (SELECT app.espace()) = 'enseignant')
  OR (parent_id = (SELECT app.adulte_actif()) AND (SELECT app.espace()) = 'famille')
  OR (kind = 'classe' AND (SELECT app.espace()) = 'famille' AND class_id = ANY ((SELECT app.classes_suivies())::uuid[])));--> statement-breakpoint
CREATE POLICY enseignant_ajoute ON threads FOR INSERT TO architect_app WITH CHECK (teacher_id = (SELECT app.adulte_actif()) AND class_id = ANY ((SELECT app.mes_classes())::uuid[]) AND (kind = 'classe' OR (student_id = ANY ((SELECT app.mes_eleves())::uuid[]) AND app.parent_de(parent_id, student_id))));--> statement-breakpoint
CREATE POLICY parent_ajoute ON threads FOR INSERT TO architect_app WITH CHECK (kind = 'prive' AND parent_id = (SELECT app.adulte_actif()) AND student_id = ANY ((SELECT app.mes_enfants())::uuid[]) AND app.enseigne(teacher_id, class_id, student_id));--> statement-breakpoint
CREATE POLICY membre_modifie ON threads FOR UPDATE TO architect_app USING ((teacher_id = (SELECT app.adulte_actif()) AND (SELECT app.espace()) = 'enseignant') OR (parent_id = (SELECT app.adulte_actif()) AND (SELECT app.espace()) = 'famille'));--> statement-breakpoint
CREATE POLICY signale_lit ON threads FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')) AND app.fil_signale(id));--> statement-breakpoint
CREATE POLICY fil_lit ON messages FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM threads t WHERE t.id = thread_id));--> statement-breakpoint
CREATE POLICY fil_ajoute ON messages FOR INSERT TO architect_app WITH CHECK ((SELECT app.acteur()) = 'adulte' AND sender_id = (SELECT app.adulte_actif()) AND EXISTS (SELECT 1 FROM threads t WHERE t.id = thread_id AND (t.kind = 'prive' OR t.teacher_id = (SELECT app.adulte_actif()))));--> statement-breakpoint
-- Marquer lu : seulement un message reçu. Le texte est protégé par un droit de colonne, plus bas.
CREATE POLICY fil_marque_lu ON messages FOR UPDATE TO architect_app USING ((SELECT app.acteur()) = 'adulte' AND sender_id IS DISTINCT FROM (SELECT app.adulte_actif()) AND EXISTS (SELECT 1 FROM threads t WHERE t.id = thread_id AND t.kind = 'prive'));--> statement-breakpoint
REVOKE UPDATE ON messages FROM architect_app;--> statement-breakpoint
GRANT UPDATE (read_at) ON messages TO architect_app;--> statement-breakpoint

CREATE POLICY soi_lit ON notifications FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()) OR student_id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY soi_modifie ON notifications FOR UPDATE TO architect_app USING (user_id = (SELECT app.utilisateur()) OR student_id = (SELECT app.eleve()));--> statement-breakpoint
CREATE POLICY enseignant_ajoute ON notifications FOR INSERT TO architect_app WITH CHECK (student_id = ANY ((SELECT app.mes_eleves())::uuid[]) AND kind IN ('defi', 'correction'));--> statement-breakpoint

CREATE POLICY soi_lit ON support_tickets FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY soi_ajoute ON support_tickets FOR INSERT TO architect_app WITH CHECK (user_id = (SELECT app.utilisateur()) AND internal_note IS NULL);--> statement-breakpoint
CREATE POLICY equipe ON support_tickets TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint
CREATE POLICY demande_lit ON support_messages FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM support_tickets s WHERE s.id = ticket_id));--> statement-breakpoint
CREATE POLICY demande_ajoute ON support_messages FOR INSERT TO architect_app WITH CHECK (author_id = (SELECT app.utilisateur()) AND from_staff = (SELECT app.equipe('administration', 'support')) AND EXISTS (SELECT 1 FROM support_tickets s WHERE s.id = ticket_id));--> statement-breakpoint
CREATE POLICY soi_lit ON reports FOR SELECT TO architect_app USING (reported_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY soi_ajoute ON reports FOR INSERT TO architect_app WITH CHECK ((SELECT app.acteur()) = 'adulte' AND reported_by = (SELECT app.adulte_actif()) AND status = 'ouvert' AND (target_kind <> 'fil' OR EXISTS (SELECT 1 FROM threads t WHERE t.id = target_id)));--> statement-breakpoint
CREATE POLICY equipe_lit ON reports FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support', 'relecture')));--> statement-breakpoint
CREATE POLICY equipe_modifie ON reports FOR UPDATE TO architect_app USING ((SELECT app.equipe('administration', 'support', 'relecture')));--> statement-breakpoint
CREATE POLICY equipe_lit ON help_votes FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint
CREATE POLICY equipe_lit ON email_log FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint

-- ============================================================ 15. Paiement : jamais lisible par un élève
CREATE POLICY client_lit ON billing_customers FOR SELECT TO architect_app USING (id = ANY ((SELECT app.mes_clients())::uuid[]));--> statement-breakpoint
CREATE POLICY client_lit ON subscriptions FOR SELECT TO architect_app USING (customer_id = ANY ((SELECT app.mes_clients())::uuid[]));--> statement-breakpoint
CREATE POLICY client_lit ON invoices FOR SELECT TO architect_app USING (customer_id = ANY ((SELECT app.mes_clients())::uuid[]));--> statement-breakpoint
CREATE POLICY ecole_lit ON licences FOR SELECT TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles_membre())::uuid[]));--> statement-breakpoint
CREATE POLICY client_lit ON refunds FOR SELECT TO architect_app USING (EXISTS (SELECT 1 FROM invoices i WHERE i.id = invoice_id AND i.customer_id = ANY ((SELECT app.mes_clients())::uuid[])));--> statement-breakpoint
CREATE POLICY client_demande ON refunds FOR INSERT TO architect_app WITH CHECK (requested_by = (SELECT app.adulte_actif()) AND status = 'demande' AND handled_by IS NULL AND EXISTS (SELECT 1 FROM invoices i WHERE i.id = invoice_id AND i.status = 'payee' AND i.total_cents >= amount_cents AND i.customer_id = ANY ((SELECT app.mes_clients())::uuid[])));--> statement-breakpoint
CREATE POLICY ecole_lit ON quotes FOR SELECT TO architect_app USING (school_id = ANY ((SELECT app.mes_ecoles())::uuid[]));--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['billing_customers', 'subscriptions', 'licences', 'invoices', 'refunds', 'quotes', 'stripe_events'] LOOP
    EXECUTE format('CREATE POLICY equipe_lit ON public.%I FOR SELECT TO architect_app USING ((SELECT app.equipe(''administration'', ''finance'', ''support'')))', t);
    IF t <> 'stripe_events' THEN
      EXECUTE format('CREATE POLICY finance_ajoute ON public.%I FOR INSERT TO architect_app WITH CHECK ((SELECT app.equipe(''administration'', ''finance'')))', t);
      EXECUTE format('CREATE POLICY finance_modifie ON public.%I FOR UPDATE TO architect_app USING ((SELECT app.equipe(''administration'', ''finance'')))', t);
    END IF;
  END LOOP;
END $$;--> statement-breakpoint

-- ============================================================ 16. IA, sécurité, service
CREATE POLICY soi ON ai_jobs TO architect_app USING (user_id = (SELECT app.adulte_actif()));--> statement-breakpoint
CREATE POLICY equipe_lit ON ai_jobs FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'relecture')) AND kind <> 'avis_correction');--> statement-breakpoint
CREATE POLICY equipe_lit ON ai_usage FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'finance')));--> statement-breakpoint
CREATE POLICY soi_lit ON usage_counters FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe_lit ON usage_counters FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint

CREATE POLICY soi_lit ON auth_events FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY equipe_lit ON auth_events FOR SELECT TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY equipe_lit ON audit_log FOR SELECT TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY support_lit ON audit_log FOR SELECT TO architect_app USING (actor_kind = 'adulte' AND (SELECT app.equipe('support')));--> statement-breakpoint
CREATE POLICY soi_ajoute ON audit_log FOR INSERT TO architect_app WITH CHECK (actor_id = (SELECT app.utilisateur()) AND actor_kind = (SELECT app.acteur()));--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['email_domain_rules', 'network_blocks', 'trusted_networks', 'security_alerts'] LOOP
    EXECUTE format('CREATE POLICY equipe ON public.%I TO architect_app USING ((SELECT app.equipe(''administration'')))', t);
  END LOOP;
END $$;--> statement-breakpoint
CREATE POLICY soi_lit ON data_requests FOR SELECT TO architect_app USING (requested_by = (SELECT app.utilisateur()));--> statement-breakpoint
CREATE POLICY soi_ajoute ON data_requests FOR INSERT TO architect_app WITH CHECK (requested_by = (SELECT app.adulte_actif()) AND status = 'recue' AND (student_id IS NULL OR student_id = ANY ((SELECT app.mes_enfants())::uuid[])));--> statement-breakpoint
CREATE POLICY equipe_lit ON data_requests FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint
CREATE POLICY equipe_modifie ON data_requests FOR UPDATE TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint
CREATE POLICY connecte_lit ON platform_settings FOR SELECT TO architect_app USING ((SELECT app.acteur()) IS NOT NULL);--> statement-breakpoint
CREATE POLICY equipe ON platform_settings TO architect_app USING ((SELECT app.equipe('administration')));--> statement-breakpoint
CREATE POLICY equipe_lit ON metrics_daily FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'relecture', 'support', 'finance')));--> statement-breakpoint
CREATE POLICY equipe_lit ON job_runs FOR SELECT TO architect_app USING ((SELECT app.equipe('administration')));
