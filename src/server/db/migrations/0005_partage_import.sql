ALTER TABLE "import_rows" DROP CONSTRAINT "import_rows_problem_ck";--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_problem_ck" CHECK ("import_rows"."problem" in ('classe_inconnue', 'doublon', 'prenom_manquant', 'enseignant_inconnu', 'eleve_connu'));--> statement-breakpoint

-- ============================================================ Statistiques de l'école : seulement les élèves dont le parent accepte le partage
-- Interne. Sans réponse au point « partage », la réponse est non. Le dernier avis compte.
CREATE FUNCTION app.eleves_partage_ecole(p_ecole uuid) RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(d.student_id) FILTER (WHERE d.granted), '{}') FROM (
    SELECT DISTINCT ON (x.student_id) x.student_id, x.granted FROM consents x
    WHERE x.scope = 'partage' AND app.ecole_visible(p_ecole) AND x.student_id IN (
      SELECT e.student_id FROM classes c JOIN enrollments e ON e.class_id = c.id WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe')
    ORDER BY x.student_id, x.signed_at DESC, x.id DESC) d
$$;--> statement-breakpoint

-- Le seuil de 10 se compte après l'exclusion.
CREATE OR REPLACE FUNCTION app.ecole_rapport(p_ecole uuid) RETURNS TABLE (annee smallint, notion text, pourcentage int, eleves bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH partage AS MATERIALIZED (SELECT unnest(app.eleves_partage_ecole(p_ecole)) AS eleve),
  base AS (
    SELECT s.grade, sp.skill_slug, sp.percent, sp.student_id
    FROM classes c JOIN skill_progress sp ON sp.class_id = c.id JOIN partage p ON p.eleve = sp.student_id JOIN students s ON s.id = sp.student_id
    WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe' AND app.ecole_visible(p_ecole)
  ), tailles AS (SELECT b.grade, count(DISTINCT b.student_id) AS n FROM base b GROUP BY b.grade),
  regroupe AS (SELECT CASE WHEN t.n >= 10 THEN b.grade END AS grade, b.skill_slug, b.percent, b.student_id FROM base b JOIN tailles t ON t.grade = b.grade)
  SELECT r.grade, r.skill_slug, round(avg(r.percent))::int, count(DISTINCT r.student_id) FROM regroupe r
  GROUP BY r.grade, r.skill_slug HAVING count(DISTINCT r.student_id) >= 10 ORDER BY r.grade NULLS LAST, r.skill_slug
$$;--> statement-breakpoint

-- Le temps par élève : au numérateur et au dénominateur, seulement ceux qui partagent. Sous 10, rien.
CREATE OR REPLACE FUNCTION app.ecole_synthese(p_ecole uuid, p_semaine date, p_maintenant timestamptz DEFAULT now())
RETURNS TABLE (classes bigint, eleves bigint, accords_recus bigint, accords_attente bigint, accords_refus bigint, enseignants bigint, enseignants_actifs bigint, invitations_ouvertes bigint, minutes_par_eleve int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH a AS MATERIALIZED (SELECT * FROM app.accords_ecole(p_ecole)), m AS (SELECT m.status, u.last_seen_at FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.school_id = p_ecole AND m.role = 'enseignant' AND m.status <> 'retire'),
  p AS MATERIALIZED (SELECT DISTINCT a.eleve FROM a WHERE a.eleve = ANY ((SELECT app.eleves_partage_ecole(p_ecole))::uuid[]))
  SELECT (SELECT count(*) FROM classes c WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe'),
    (SELECT count(DISTINCT eleve) FROM a), (SELECT count(DISTINCT eleve) FROM a WHERE etat = 'recu'),
    (SELECT count(DISTINCT eleve) FROM a WHERE etat = 'attente'), (SELECT count(DISTINCT eleve) FROM a WHERE etat = 'refus'),
    (SELECT count(*) FROM m), (SELECT count(*) FROM m WHERE last_seen_at >= p_maintenant - interval '30 days'), (SELECT count(*) FROM m WHERE status = 'invite'),
    (SELECT CASE WHEN (SELECT count(*) FROM p) >= 10 THEN round(sum(t.minutes)::numeric / (SELECT count(*) FROM p))::int END
      FROM play_time t WHERE t.class_id IN (SELECT classe FROM a) AND t.student_id IN (SELECT eleve FROM p) AND t.day >= p_semaine AND t.day < p_semaine + 7)
  WHERE app.ecole_visible(p_ecole)
$$;--> statement-breakpoint

-- ============================================================ Titre d'un jeu joué
-- L'élève, ou son parent, relit le titre d'un jeu que l'enfant a vraiment ouvert, même privé. Ni le contenu, ni l'auteur.
CREATE FUNCTION app.titres_joues(p_eleve uuid) RETURNS TABLE (jeu uuid, titre text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT g.id, g.title FROM (SELECT DISTINCT a.game_id FROM attempts a WHERE a.student_id = p_eleve AND (p_eleve = app.eleve() OR p_eleve = ANY (app.mes_enfants()))) j JOIN games g ON g.id = j.game_id
$$;--> statement-breakpoint

-- ============================================================ Import d'école
-- Une classe créée par la direction a un code, comme les autres. La direction l'ouvre sans pouvoir le lire : vrai si la classe en a un bon.
CREATE FUNCTION app.ouvrir_code_classe(p_classe uuid, p_code text, p_fin timestamptz) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT (p_classe = ANY (app.classes_de_mon_ecole())) OR p_fin <= now() THEN RETURN false; END IF;
  UPDATE class_codes c SET revoked_at = now() WHERE c.class_id = p_classe AND c.revoked_at IS NULL AND c.expires_at <= now();
  INSERT INTO class_codes (class_id, code, expires_at) VALUES (p_classe, p_code, p_fin) ON CONFLICT DO NOTHING;
  RETURN EXISTS (SELECT 1 FROM class_codes c WHERE c.class_id = p_classe AND c.revoked_at IS NULL AND c.expires_at > now());
END $$;--> statement-breakpoint
-- Un élève de l'école change de classe. Il quitte ses autres classes de l'école, pas ses groupes de soutien, et garde son compte et ses accords.
CREATE FUNCTION app.changer_de_classe(p_eleve uuid, p_classe uuid, p_annee smallint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE ecole uuid;
BEGIN
  SELECT c.school_id INTO ecole FROM classes c WHERE c.id = p_classe AND c.school_id = ANY (app.mes_ecoles()) AND c.archived_at IS NULL AND c.kind = 'classe';
  IF ecole IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM students s WHERE s.id = p_eleve AND s.erase_by IS NULL
    AND (s.school_id = ecole OR EXISTS (SELECT 1 FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = s.id AND e.left_at IS NULL AND c.school_id = ecole)) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE enrollments e SET left_at = now() FROM classes c WHERE c.id = e.class_id AND e.student_id = p_eleve AND e.left_at IS NULL AND e.class_id <> p_classe AND c.school_id = ecole AND c.kind = 'classe';
  INSERT INTO enrollments (class_id, student_id) VALUES (p_classe, p_eleve) ON CONFLICT (class_id, student_id) DO UPDATE SET left_at = NULL, created_at = now();
  UPDATE students s SET grade = p_annee, school_id = ecole, updated_at = now() WHERE s.id = p_eleve;
  RETURN true;
END $$;--> statement-breakpoint
GRANT INSERT, UPDATE ON class_codes TO architect_interne;--> statement-breakpoint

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
REVOKE EXECUTE ON FUNCTION app.eleves_partage_ecole(uuid) FROM architect_app;
