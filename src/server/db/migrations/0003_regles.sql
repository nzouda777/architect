-- Règles tenues par la base et opérations atomiques.

-- ============================================================ 1. Journaux et accords : jamais modifiés
CREATE FUNCTION app.refuser_modification() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'La table % est en ajout seulement', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;--> statement-breakpoint
CREATE TRIGGER audit_log_fige BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION app.refuser_modification();--> statement-breakpoint
CREATE TRIGGER auth_events_fige BEFORE UPDATE ON auth_events FOR EACH ROW EXECUTE FUNCTION app.refuser_modification();--> statement-breakpoint
-- Effacer un élève efface ses accords (cascade). Les modifier est impossible.
CREATE TRIGGER consents_fige BEFORE UPDATE ON consents FOR EACH ROW EXECUTE FUNCTION app.refuser_modification();--> statement-breakpoint
CREATE TRIGGER consent_versions_fige BEFORE UPDATE OR DELETE ON consent_versions FOR EACH ROW EXECUTE FUNCTION app.refuser_modification();--> statement-breakpoint

-- ============================================================ 2. Parties
CREATE FUNCTION app.verifier_partie() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE d assignments%ROWTYPE; t tournaments%ROWTYPE; faits int;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.id, NEW.student_id, NEW.game_id, NEW.game_version_id, NEW.context, NEW.assignment_id, NEW.tournament_id, NEW.max_points, NEW.item_count, NEW.started_at)
       IS DISTINCT FROM (OLD.id, OLD.student_id, OLD.game_id, OLD.game_version_id, OLD.context, OLD.assignment_id, OLD.tournament_id, OLD.max_points, OLD.item_count, OLD.started_at)
       AND app.acteur() IS NOT NULL THEN
      RAISE EXCEPTION 'Une partie ne change ni d''élève ni de jeu' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.status <> 'en_cours' AND (NEW.status, NEW.points, NEW.finished_at, NEW.first_try_correct, NEW.duration_seconds)
       IS DISTINCT FROM (OLD.status, OLD.points, OLD.finished_at, OLD.first_try_correct, OLD.duration_seconds) THEN
      RAISE EXCEPTION 'Cette partie est déjà finie' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  -- Sans identité (données de démonstration), les contrôles d'inscription sont laissés aux contraintes.
  IF app.acteur() IS NULL THEN RETURN NEW; END IF;

  IF NEW.class_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.class_id = NEW.class_id AND e.student_id = NEW.student_id AND e.left_at IS NULL) THEN
    RAISE EXCEPTION 'Élève hors de cette classe' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.assignment_id IS NOT NULL THEN
    -- La ligne de l'élève sert de verrou : deux onglets ne dépassent pas le nombre d'essais.
    PERFORM 1 FROM assignment_targets x WHERE x.assignment_id = NEW.assignment_id AND x.student_id = NEW.student_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Défi non donné à cet élève' USING ERRCODE = 'check_violation'; END IF;
    SELECT * INTO d FROM assignments a WHERE a.id = NEW.assignment_id;
    IF d.class_id IS DISTINCT FROM NEW.class_id OR d.game_id IS DISTINCT FROM NEW.game_id OR d.deleted_at IS NOT NULL
       OR NOT (d.status = 'ouvert' OR (d.status = 'termine' AND NEW.offline AND NEW.started_at <= d.due_at)) THEN
      RAISE EXCEPTION 'Défi fermé' USING ERRCODE = 'check_violation';
    END IF;
    SELECT count(*) INTO faits FROM attempts a WHERE a.assignment_id = NEW.assignment_id AND a.student_id = NEW.student_id;
    IF d.max_attempts IS NOT NULL AND faits >= d.max_attempts THEN
      RAISE EXCEPTION 'Plus aucun essai' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  IF NEW.context = 'tournoi' THEN
    SELECT * INTO t FROM tournaments x WHERE x.id = NEW.tournament_id;
    IF t.status <> 'ouvert' OR now() NOT BETWEEN t.starts_at AND t.ends_at OR t.class_id IS DISTINCT FROM NEW.class_id OR t.game_id <> NEW.game_id
       OR NOT EXISTS (SELECT 1 FROM tournament_entries e JOIN leagues l ON l.id = e.league_id WHERE l.tournament_id = t.id AND e.student_id = NEW.student_id)
       OR NOT app.accord(NEW.student_id, 'tournois') THEN
      RAISE EXCEPTION 'Tournoi fermé pour cet élève' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER attempts_verifie BEFORE INSERT OR UPDATE ON attempts FOR EACH ROW EXECUTE FUNCTION app.verifier_partie();--> statement-breakpoint

-- Fin de partie : briques (cinq points = une brique, une seule fois), meilleur résultat du défi, dernière activité.
CREATE FUNCTION app.terminer_partie() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.points >= 5 THEN
    INSERT INTO brick_ledger (student_id, delta, reason, attempt_id, created_at)
    VALUES (NEW.student_id, NEW.points / 5, 'partie', NEW.id, NEW.finished_at) ON CONFLICT (attempt_id) DO NOTHING;
  END IF;
  IF NEW.assignment_id IS NOT NULL THEN
    UPDATE assignment_targets x SET
      completed_at = coalesce(x.completed_at, NEW.finished_at),
      best_points = greatest(x.best_points, NEW.points),
      max_points = NEW.max_points
    WHERE x.assignment_id = NEW.assignment_id AND x.student_id = NEW.student_id;
  END IF;
  UPDATE students s SET last_active_at = greatest(s.last_active_at, NEW.finished_at) WHERE s.id = NEW.student_id;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER attempts_fin_ajout AFTER INSERT ON attempts FOR EACH ROW WHEN (NEW.status = 'terminee') EXECUTE FUNCTION app.terminer_partie();--> statement-breakpoint
CREATE TRIGGER attempts_fin_modif AFTER UPDATE ON attempts FOR EACH ROW WHEN (NEW.status = 'terminee' AND OLD.status = 'en_cours') EXECUTE FUNCTION app.terminer_partie();--> statement-breakpoint

-- Travail écrit rendu : le défi est fait.
CREATE FUNCTION app.travail_rendu() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE assignment_targets x SET completed_at = coalesce(x.completed_at, NEW.submitted_at) WHERE x.assignment_id = NEW.assignment_id AND x.student_id = NEW.student_id;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER submissions_rendu AFTER INSERT ON submissions FOR EACH ROW EXECUTE FUNCTION app.travail_rendu();--> statement-breakpoint

-- Aucun tournoi sans l'accord du parent, quel que soit le chemin.
CREATE FUNCTION app.verifier_inscription() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app.accord(NEW.student_id, 'tournois') THEN
    RAISE EXCEPTION 'Accord du parent manquant pour les tournois' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER tournament_entries_accord BEFORE INSERT ON tournament_entries FOR EACH ROW EXECUTE FUNCTION app.verifier_inscription();--> statement-breakpoint

-- Dernier message d'un fil, pour trier la liste.
CREATE FUNCTION app.dater_fil() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE threads SET last_message_at = NEW.created_at WHERE id = NEW.thread_id;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER messages_date AFTER INSERT ON messages FOR EACH ROW EXECUTE FUNCTION app.dater_fil();--> statement-breakpoint

-- ============================================================ 3. Quotas et limites : une seule requête, jamais « lire puis écrire »
-- Rend le nouveau total, ou rien si la limite est atteinte.
CREATE FUNCTION app.consommer_quota(p_compteur text, p_periode date, p_limite int, p_quantite int DEFAULT 1) RETURNS int
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO usage_counters AS u (user_id, counter, period_start, used)
  SELECT app.adulte_actif(), p_compteur, p_periode, p_quantite WHERE app.adulte_actif() IS NOT NULL AND p_quantite BETWEEN 1 AND p_limite
  ON CONFLICT (user_id, counter, period_start) DO UPDATE SET used = u.used + excluded.used, updated_at = now() WHERE u.used + excluded.used <= p_limite
  RETURNING used
$$;--> statement-breakpoint
-- Un échec ne consomme pas le quota.
CREATE FUNCTION app.rendre_quota(p_utilisateur uuid, p_compteur text, p_periode date, p_quantite int DEFAULT 1) RETURNS int
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE usage_counters SET used = greatest(used - p_quantite, 0), updated_at = now()
  WHERE p_quantite > 0 AND user_id = p_utilisateur AND counter = p_compteur AND period_start = p_periode
    AND (app.systeme() OR p_utilisateur = app.adulte_actif())
  RETURNING used
$$;--> statement-breakpoint

-- Limite d'essais. `p_cle` est une empreinte. L'attente double à chaque blocage de suite, 24 h au plus.
CREATE FUNCTION app.compter_essai(p_action text, p_cle text, p_max int, p_fenetre interval, p_blocage interval DEFAULT NULL)
RETURNS TABLE (autorise boolean, reste int, attendre_secondes int)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO rate_limits AS r (action, key, window_start, count, updated_at) VALUES (p_action, p_cle, now(), 1, now())
  ON CONFLICT (action, key) DO UPDATE SET
    -- Bloqué : rien ne bouge. Fenêtre finie : on repart à un. Sinon : un de plus.
    count = CASE WHEN r.blocked_until > now() THEN r.count WHEN r.window_start + p_fenetre <= now() OR r.blocked_until <= now() THEN 1 ELSE r.count + 1 END,
    window_start = CASE WHEN r.blocked_until > now() THEN r.window_start WHEN r.window_start + p_fenetre <= now() OR r.blocked_until <= now() THEN now() ELSE r.window_start END,
    blocked_until = CASE
      WHEN r.blocked_until > now() THEN r.blocked_until
      WHEN r.window_start + p_fenetre <= now() OR r.blocked_until <= now() THEN NULL
      WHEN r.count + 1 > p_max THEN now() + least(coalesce(p_blocage, p_fenetre) * power(2, least(r.strikes, 10)), interval '24 hours') END,
    strikes = CASE
      WHEN r.blocked_until > now() THEN r.strikes
      WHEN r.window_start + p_fenetre * 4 <= now() THEN 0
      WHEN r.blocked_until IS NULL AND r.window_start + p_fenetre > now() AND r.count + 1 > p_max THEN r.strikes + 1
      ELSE r.strikes END,
    updated_at = now()
  RETURNING r.blocked_until IS NULL AND r.count <= p_max, greatest(p_max - r.count, 0), coalesce(ceil(extract(epoch FROM r.blocked_until - now()))::int, 0)
$$;--> statement-breakpoint

-- ============================================================ 4. Élève
-- Acheter un décor : la ligne de l'élève est verrouillée, le solde ne devient jamais négatif.
CREATE FUNCTION app.acheter_decor(p_decor text) RETURNS TABLE (resultat text, briques int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE moi uuid := app.eleve(); prix int; solde int; ligne uuid;
BEGIN
  IF moi IS NULL THEN RETURN; END IF;
  PERFORM 1 FROM students s WHERE s.id = moi FOR UPDATE;
  SELECT coalesce(sum(b.delta), 0) INTO solde FROM brick_ledger b WHERE b.student_id = moi;
  SELECT c.bricks INTO prix FROM house_catalog c WHERE c.slug = p_decor AND c.active;
  IF prix IS NULL THEN RETURN QUERY SELECT 'inconnu', solde; RETURN; END IF;
  IF EXISTS (SELECT 1 FROM house_items h WHERE h.student_id = moi AND h.item_slug = p_decor) THEN RETURN QUERY SELECT 'deja_achete', solde; RETURN; END IF;
  IF solde < prix THEN RETURN QUERY SELECT 'pas_assez', solde; RETURN; END IF;
  INSERT INTO house_items (student_id, item_slug) VALUES (moi, p_decor) RETURNING id INTO ligne;
  INSERT INTO brick_ledger (student_id, delta, reason, house_item_id) VALUES (moi, -prix, 'decor', ligne);
  RETURN QUERY SELECT 'achete', solde - prix;
END $$;--> statement-breakpoint

-- Les coéquipiers : prénom et initiale seulement, et seulement dans mon équipe.
CREATE FUNCTION app.mon_equipe(p_equipe uuid) RETURNS TABLE (membre uuid, prenom text, initiale text, prete boolean, moi boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT tm.id, s.first_name, s.last_initial, tm.ready_at IS NOT NULL, s.id = app.eleve()
  FROM team_members tm JOIN students s ON s.id = tm.student_id
  WHERE tm.team_id = p_equipe AND p_equipe = ANY (app.equipes_de_l_eleve())
  ORDER BY (s.id = app.eleve()) DESC, s.first_name
$$;--> statement-breakpoint

-- Classement : les cinq meilleures parties de chaque semaine. Rend les premiers et la ligne du demandeur, jamais un identifiant d'élève.
CREATE FUNCTION app.classement(p_ligue uuid, p_debut timestamptz, p_fin timestamptz, p_limite int DEFAULT 6)
RETURNS TABLE (rang bigint, pseudo text, points bigint, moi boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH ligue AS (
    SELECT l.id, l.tournament_id FROM leagues l JOIN tournaments t ON t.id = l.tournament_id WHERE l.id = p_ligue AND (
      EXISTS (SELECT 1 FROM tournament_entries e WHERE e.league_id = l.id AND (e.student_id = app.eleve() OR e.student_id = ANY (app.mes_enfants())))
      OR t.class_id = ANY (app.mes_classes()) OR app.equipe('administration'))
  ), parties AS (
    SELECT e.id AS inscription, a.points, row_number() OVER (PARTITION BY e.id, date_trunc('week', a.finished_at AT TIME ZONE 'America/Toronto') ORDER BY a.points DESC, a.finished_at) AS n
    FROM ligue l JOIN tournament_entries e ON e.league_id = l.id AND e.check_status <> 'refuse'
    JOIN attempts a ON a.tournament_id = l.tournament_id AND a.student_id = e.student_id
    WHERE a.status = 'terminee' AND a.check_status <> 'refuse' AND a.finished_at >= p_debut AND a.finished_at < p_fin
  ), totaux AS (
    SELECT p.inscription, sum(p.points) AS total FROM parties p WHERE p.n <= 5 GROUP BY p.inscription
  ), rangs AS (
    SELECT rank() OVER (ORDER BY t.total DESC) AS rang, e.pseudo, t.total, coalesce(e.student_id = app.eleve() OR e.student_id = ANY (app.mes_enfants()), false) AS moi
    FROM totaux t JOIN tournament_entries e ON e.id = t.inscription
  )
  SELECT r.rang, r.pseudo, r.total, r.moi FROM rangs r WHERE r.rang <= least(p_limite, 50) OR r.moi ORDER BY r.rang, r.pseudo
$$;--> statement-breakpoint
CREATE FUNCTION app.finale_presence(p_ligue uuid) RETURNS TABLE (finalistes bigint, presents bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT count(*), count(e.ready_at) FROM tournament_entries e WHERE e.league_id = p_ligue AND e.finalist AND app.acteur() IS NOT NULL
$$;--> statement-breakpoint
-- S'inscrire à un tournoi public : ma ligue seulement, avec mon nom de jeu. L'accord du parent est vérifié par le déclencheur.
CREATE FUNCTION app.inscrire_tournoi(p_ligue uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE e uuid;
BEGIN
  INSERT INTO tournament_entries (league_id, student_id, pseudo)
  SELECT l.id, s.id, s.pseudo FROM students s JOIN leagues l ON l.id = p_ligue AND l.grade = s.grade
  JOIN tournaments t ON t.id = l.tournament_id AND t.class_id IS NULL AND t.status = 'ouvert'
  WHERE s.id = app.eleve() AND s.pseudo IS NOT NULL
  ON CONFLICT (league_id, student_id) DO NOTHING RETURNING id INTO e;
  IF e IS NULL THEN SELECT x.id INTO e FROM tournament_entries x WHERE x.league_id = p_ligue AND x.student_id = app.eleve(); END IF;
  RETURN e;
END $$;--> statement-breakpoint
-- Entrer dans une classe avec son code, pour soi (élève) ou pour son enfant (parent).
CREATE FUNCTION app.rejoindre_classe(p_code text, p_eleve uuid) RETURNS uuid
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO enrollments AS e (class_id, student_id)
  SELECT c.class_id, p_eleve FROM class_codes c JOIN classes k ON k.id = c.class_id AND k.archived_at IS NULL
  WHERE c.code = upper(btrim(p_code)) AND c.revoked_at IS NULL AND c.expires_at > now() AND (p_eleve = app.eleve() OR p_eleve = ANY (app.mes_enfants()))
  ON CONFLICT (class_id, student_id) DO UPDATE SET left_at = NULL
  RETURNING e.class_id
$$;--> statement-breakpoint

-- Un enseignant saisit le code de son école (PrfAbonnement). Il faut une licence en cours. Une personne retirée ne revient pas seule.
CREATE FUNCTION app.rejoindre_ecole(p_code text) RETURNS uuid
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO memberships AS m (user_id, school_id, role, status)
  SELECT app.adulte_actif(), s.id, 'enseignant', 'actif' FROM schools s
  WHERE s.join_code = upper(btrim(p_code)) AND app.acteur() = 'adulte' AND app.espace() = 'enseignant' AND app.adulte_actif() IS NOT NULL
    AND EXISTS (SELECT 1 FROM licences l WHERE l.school_id = s.id AND l.status = 'active' AND l.ends_on >= current_date)
  ON CONFLICT DO NOTHING
  RETURNING m.school_id
$$;--> statement-breakpoint

-- ============================================================ 5. École : des comptes, jamais un nom d'élève
CREATE FUNCTION app.ecole_visible(p_ecole uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT p_ecole = ANY (app.mes_ecoles()) OR app.equipe('administration', 'support') OR app.systeme()
$$;--> statement-breakpoint
-- État de l'accord « compte » pour chaque élève d'une école : recu, attente, refus ou aucun.
CREATE FUNCTION app.accords_ecole(p_ecole uuid) RETURNS TABLE (eleve uuid, classe uuid, etat text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT e.student_id, c.id, CASE
      WHEN d.granted AND d.version_id = app.version_accord() THEN 'recu'
      WHEN d.granted = false THEN 'refus'
      WHEN EXISTS (SELECT 1 FROM consent_requests q WHERE q.student_id = e.student_id AND q.status = 'envoyee') THEN 'attente'
      ELSE 'aucun' END
  FROM classes c JOIN enrollments e ON e.class_id = c.id AND e.left_at IS NULL
  LEFT JOIN LATERAL (SELECT x.granted, x.version_id FROM consents x WHERE x.student_id = e.student_id AND x.scope = 'compte' ORDER BY x.signed_at DESC, x.id DESC LIMIT 1) d ON true
  WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe' AND app.ecole_visible(p_ecole)
$$;--> statement-breakpoint
CREATE FUNCTION app.ecole_synthese(p_ecole uuid, p_semaine date, p_maintenant timestamptz DEFAULT now())
RETURNS TABLE (classes bigint, eleves bigint, accords_recus bigint, accords_attente bigint, accords_refus bigint, enseignants bigint, enseignants_actifs bigint, invitations_ouvertes bigint, minutes_par_eleve int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH a AS MATERIALIZED (SELECT * FROM app.accords_ecole(p_ecole)), m AS (SELECT m.status, u.last_seen_at FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.school_id = p_ecole AND m.role = 'enseignant' AND m.status <> 'retire')
  SELECT (SELECT count(*) FROM classes c WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe'),
    (SELECT count(DISTINCT eleve) FROM a), (SELECT count(DISTINCT eleve) FROM a WHERE etat = 'recu'),
    (SELECT count(DISTINCT eleve) FROM a WHERE etat = 'attente'), (SELECT count(DISTINCT eleve) FROM a WHERE etat = 'refus'),
    (SELECT count(*) FROM m), (SELECT count(*) FROM m WHERE last_seen_at >= p_maintenant - interval '30 days'), (SELECT count(*) FROM m WHERE status = 'invite'),
    (SELECT round(sum(p.minutes)::numeric / nullif((SELECT count(DISTINCT eleve) FROM a), 0))::int FROM play_time p WHERE p.class_id IN (SELECT classe FROM a) AND p.day >= p_semaine AND p.day < p_semaine + 7)
  WHERE app.ecole_visible(p_ecole)
$$;--> statement-breakpoint
CREATE FUNCTION app.ecole_classes(p_ecole uuid) RETURNS TABLE (id uuid, nom text, annee smallint, enseignants text[], eleves bigint, accords bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH a AS MATERIALIZED (SELECT * FROM app.accords_ecole(p_ecole))
  SELECT c.id, c.name, c.grade, ARRAY(SELECT u.name FROM class_teachers ct JOIN users u ON u.id = ct.user_id WHERE ct.class_id = c.id ORDER BY u.name),
    (SELECT count(*) FROM a WHERE a.classe = c.id), (SELECT count(*) FROM a WHERE a.classe = c.id AND a.etat = 'recu')
  FROM classes c WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe' AND app.ecole_visible(p_ecole)
  ORDER BY c.grade, c.name
$$;--> statement-breakpoint
-- Réussite par notion et par niveau. Sous 10 élèves, un niveau rejoint le groupe « autres » (annee vide) ; sous 10 encore, il disparaît.
CREATE FUNCTION app.ecole_rapport(p_ecole uuid) RETURNS TABLE (annee smallint, notion text, pourcentage int, eleves bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH base AS (
    SELECT s.grade, sp.skill_slug, sp.percent, sp.student_id
    FROM classes c JOIN skill_progress sp ON sp.class_id = c.id JOIN students s ON s.id = sp.student_id
    WHERE c.school_id = p_ecole AND c.archived_at IS NULL AND c.kind = 'classe' AND app.ecole_visible(p_ecole)
  ), tailles AS (SELECT b.grade, count(DISTINCT b.student_id) AS n FROM base b GROUP BY b.grade),
  regroupe AS (SELECT CASE WHEN t.n >= 10 THEN b.grade END AS grade, b.skill_slug, b.percent, b.student_id FROM base b JOIN tailles t ON t.grade = b.grade)
  SELECT r.grade, r.skill_slug, round(avg(r.percent))::int, count(DISTINCT r.student_id) FROM regroupe r
  GROUP BY r.grade, r.skill_slug HAVING count(DISTINCT r.student_id) >= 10 ORDER BY r.grade NULLS LAST, r.skill_slug
$$;--> statement-breakpoint

-- ============================================================ 6. Invitations et accords, une fois connecté
CREATE FUNCTION app.accepter_invitation(p_empreinte text) RETURNS TABLE (genre text, ecole uuid, eleve uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE i invitations%ROWTYPE; moi uuid := app.adulte_actif();
BEGIN
  SELECT * INTO i FROM invitations x WHERE x.token_hash = p_empreinte AND x.status = 'envoyee' AND x.expires_at > now()
    AND x.email = (SELECT u.email FROM users u WHERE u.id = moi AND u.email_verified) FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF i.kind IN ('enseignant', 'direction') THEN
    INSERT INTO memberships (user_id, school_id, role, status) VALUES (moi, i.school_id, i.kind, 'actif') ON CONFLICT (user_id, school_id, role) DO UPDATE SET status = 'actif', updated_at = now();
  ELSIF i.kind = 'parent' THEN
    INSERT INTO guardianships (user_id, student_id, is_primary) VALUES (moi, i.student_id, false) ON CONFLICT (user_id, student_id) DO NOTHING;
  ELSE
    INSERT INTO staff_roles (user_id, role, granted_by) VALUES (moi, i.staff_role, i.invited_by) ON CONFLICT (user_id, role) DO UPDATE SET revoked_at = NULL;
  END IF;
  UPDATE invitations x SET status = 'acceptee', answered_at = now() WHERE x.id = i.id;
  RETURN QUERY SELECT i.kind, i.school_id, i.student_id;
END $$;--> statement-breakpoint
-- Le parent qui a répondu à une demande ouvre ensuite son espace : l'enfant s'y rattache, avec le même courriel vérifié.
CREATE FUNCTION app.rattacher_enfant(p_empreinte text) RETURNS uuid
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO guardianships AS g (user_id, student_id, is_primary)
  SELECT u.id, q.student_id, NOT EXISTS (SELECT 1 FROM guardianships x WHERE x.student_id = q.student_id)
  FROM consent_requests q JOIN users u ON u.id = app.adulte_actif() AND u.email_verified AND u.email = q.parent_email
  WHERE q.token_hash = p_empreinte AND q.status = 'acceptee' AND q.expires_at > now()
  ON CONFLICT (user_id, student_id) DO UPDATE SET user_id = excluded.user_id
  RETURNING g.student_id
$$;--> statement-breakpoint

-- ============================================================ 7. Entrée, avant toute identité : architect_auth seulement
-- Chaque fonction demande une preuve (code, carte, jeton) et rend le minimum.
CREATE FUNCTION connexion.eleves_par_code(p_code text) RETURNS TABLE (eleve uuid, prenom text, initiale text, classe text, image_fermee boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.id, s.first_name, s.last_initial, k.name, coalesce(sc.image_locked_at IS NOT NULL, false)
  FROM class_codes c JOIN classes k ON k.id = c.class_id AND k.archived_at IS NULL
  JOIN enrollments e ON e.class_id = k.id AND e.left_at IS NULL JOIN students s ON s.id = e.student_id AND s.erase_by IS NULL
  LEFT JOIN student_credentials sc ON sc.student_id = s.id
  WHERE c.code = upper(btrim(p_code)) AND c.revoked_at IS NULL AND c.expires_at > now() AND app.accord(s.id, 'compte')
  ORDER BY s.first_name, s.last_initial
$$;--> statement-breakpoint
CREATE FUNCTION connexion.eleve_par_carte(p_carte text) RETURNS TABLE (eleve uuid, prenom text, initiale text, classe text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.id, s.first_name, s.last_initial, (SELECT k.name FROM enrollments e JOIN classes k ON k.id = e.class_id WHERE e.student_id = s.id AND e.left_at IS NULL ORDER BY e.created_at DESC LIMIT 1)
  FROM student_credentials sc JOIN students s ON s.id = sc.student_id AND s.erase_by IS NULL
  WHERE sc.card_hash = p_carte AND app.accord(s.id, 'compte')
$$;--> statement-breakpoint
-- Image secrète, avec le code de la classe OU la carte comme première preuve.
-- Résultat : ouvert, faux, bloque, sans_image, refuse. Trois erreurs ferment l'image et préviennent les enseignants.
CREATE FUNCTION connexion.entrer_par_image(p_eleve uuid, p_code text, p_carte text, p_image text, p_session text, p_expire timestamptz)
RETURNS TABLE (resultat text, essais_restants int)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c student_credentials%ROWTYPE; n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM connexion.eleves_par_code(p_code) x WHERE x.eleve = p_eleve) AND NOT EXISTS (SELECT 1 FROM connexion.eleve_par_carte(p_carte) x WHERE x.eleve = p_eleve) THEN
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
-- La carte porte un long jeton aléatoire : elle ouvre seule, et rouvre l'entrée par image.
CREATE FUNCTION connexion.entrer_par_carte(p_carte text, p_session text, p_expire timestamptz) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE e uuid;
BEGIN
  SELECT x.eleve INTO e FROM connexion.eleve_par_carte(p_carte) x;
  IF e IS NULL THEN RETURN NULL; END IF;
  UPDATE student_credentials x SET failed_image_count = 0, image_locked_at = NULL WHERE x.student_id = e;
  INSERT INTO student_sessions (student_id, token_hash, method, expires_at) VALUES (e, p_session, 'carte', least(p_expire, now() + interval '12 hours'));
  RETURN e;
END $$;--> statement-breakpoint
-- Un parent ouvre l'espace de son enfant (CptProfils). L'identifiant du parent vient de sa session.
CREATE FUNCTION connexion.entrer_par_parent(p_parent uuid, p_eleve uuid, p_session text, p_expire timestamptz) RETURNS boolean
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH s AS (
    INSERT INTO student_sessions (student_id, token_hash, method, expires_at)
    SELECT g.student_id, p_session, 'parent', least(p_expire, now() + interval '12 hours') FROM guardianships g JOIN users u ON u.id = g.user_id AND u.status = 'actif' JOIN students e ON e.id = g.student_id AND e.erase_by IS NULL
    WHERE g.user_id = p_parent AND g.student_id = p_eleve AND app.accord(p_eleve, 'compte') RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM s)
$$;--> statement-breakpoint
CREATE FUNCTION connexion.session_eleve(p_session text) RETURNS TABLE (eleve uuid, expire timestamptz)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE student_sessions x SET last_seen_at = now() WHERE x.token_hash = p_session AND x.revoked_at IS NULL AND x.last_seen_at < now() - interval '1 minute';
  -- Un accord retiré ferme la session à la lecture suivante.
  SELECT x.student_id, x.expires_at FROM student_sessions x JOIN students s ON s.id = x.student_id AND s.erase_by IS NULL
  WHERE x.token_hash = p_session AND x.revoked_at IS NULL AND x.expires_at > now() AND app.accord(x.student_id, 'compte')
$$;--> statement-breakpoint
CREATE FUNCTION connexion.fermer_session_eleve(p_session text) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE student_sessions x SET revoked_at = now() WHERE x.token_hash = p_session AND x.revoked_at IS NULL
$$;--> statement-breakpoint

CREATE FUNCTION connexion.accord_par_jeton(p_empreinte text) RETURNS TABLE (demande uuid, prenom text, classe text, ecole text, enseignant text, version int, statut text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT q.id, s.first_name, k.name, h.name, u.name, v.version, q.status
  FROM consent_requests q JOIN students s ON s.id = q.student_id JOIN consent_versions v ON v.id = q.version_id
  LEFT JOIN classes k ON k.id = q.class_id LEFT JOIN schools h ON h.id = k.school_id LEFT JOIN users u ON u.id = q.requested_by
  WHERE q.token_hash = p_empreinte AND q.expires_at > now() AND q.status <> 'annulee'
$$;--> statement-breakpoint
-- Réponse point par point. Sans « compte », tout est refusé et le courriel du parent est effacé. Une demande ne sert qu'une fois.
CREATE FUNCTION connexion.repondre_accord(p_empreinte text, p_signataire text, p_compte boolean, p_tournois boolean, p_partage boolean, p_utilisateur uuid DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE q consent_requests%ROWTYPE;
BEGIN
  SELECT * INTO q FROM consent_requests x WHERE x.token_hash = p_empreinte AND x.status = 'envoyee' AND x.expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO consents (student_id, version_id, request_id, scope, granted, signer_name, signer_user_id)
  VALUES (q.student_id, q.version_id, q.id, 'compte', p_compte, p_signataire, p_utilisateur),
         (q.student_id, q.version_id, q.id, 'tournois', p_compte AND p_tournois, p_signataire, p_utilisateur),
         (q.student_id, q.version_id, q.id, 'partage', p_compte AND p_partage, p_signataire, p_utilisateur);
  UPDATE consent_requests x SET status = CASE WHEN p_compte THEN 'acceptee' ELSE 'refusee' END, answered_at = now(), parent_email = CASE WHEN p_compte THEN x.parent_email END WHERE x.id = q.id;
  RETURN true;
END $$;--> statement-breakpoint
CREATE FUNCTION connexion.invitation_par_jeton(p_empreinte text) RETURNS TABLE (genre text, ecole text, invite_par text, courriel text, eleve text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT i.kind, h.name, u.name, i.email, s.first_name FROM invitations i LEFT JOIN schools h ON h.id = i.school_id LEFT JOIN users u ON u.id = i.invited_by LEFT JOIN students s ON s.id = i.student_id
  WHERE i.token_hash = p_empreinte AND i.status = 'envoyee' AND i.expires_at > now()
$$;--> statement-breakpoint

-- ============================================================ 8. Conservation : tâches planifiées seulement
CREATE FUNCTION app.purger_journaux() RETURNS TABLE (connexions bigint, compteurs bigint, sessions bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a bigint; b bigint; c bigint;
BEGIN
  IF NOT app.systeme() THEN RAISE EXCEPTION 'Réservé aux tâches planifiées' USING ERRCODE = 'insufficient_privilege'; END IF;
  DELETE FROM auth_events WHERE created_at < now() - interval '90 days'; GET DIAGNOSTICS a = ROW_COUNT;
  DELETE FROM rate_limits WHERE updated_at < now() - interval '24 hours' AND (blocked_until IS NULL OR blocked_until < now()); GET DIAGNOSTICS b = ROW_COUNT;
  DELETE FROM student_sessions WHERE expires_at < now() - interval '1 day'; GET DIAGNOSTICS c = ROW_COUNT;
  RETURN QUERY SELECT a, b, c;
END $$;--> statement-breakpoint
-- Efface un élève et tout ce qui en dépend. Seulement s'il est demandé ou sans activité depuis 12 mois.
CREATE FUNCTION app.effacer_eleve(p_eleve uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app.systeme() THEN RAISE EXCEPTION 'Réservé aux tâches planifiées' USING ERRCODE = 'insufficient_privilege'; END IF;
  DELETE FROM students s WHERE s.id = p_eleve AND (s.erase_by IS NOT NULL OR coalesce(s.last_active_at, s.created_at) < now() - interval '12 months');
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO audit_log (actor_kind, action, target_kind, target_id) VALUES ('systeme', 'eleve_efface', 'eleve', p_eleve);
  RETURN true;
END $$;--> statement-breakpoint
-- Un compte lié à des factures bloque l'effacement (clé « restrict ») : la tâche doit d'abord anonymiser le client de paiement.
CREATE FUNCTION app.effacer_compte(p_utilisateur uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT app.systeme() THEN RAISE EXCEPTION 'Réservé aux tâches planifiées' USING ERRCODE = 'insufficient_privilege'; END IF;
  DELETE FROM users u WHERE u.id = p_utilisateur AND u.erase_by IS NOT NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO audit_log (actor_kind, action, target_kind, target_id) VALUES ('systeme', 'compte_efface', 'compte', p_utilisateur);
  RETURN true;
END $$;--> statement-breakpoint

-- ============================================================ 9. Propriété et droits d'exécution
GRANT CREATE ON SCHEMA app, connexion TO architect_interne;--> statement-breakpoint
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS nom FROM pg_proc p WHERE p.pronamespace IN ('app'::regnamespace, 'connexion'::regnamespace) AND p.prosecdef LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO architect_interne', f.nom);
  END LOOP;
END $$;--> statement-breakpoint
REVOKE CREATE ON SCHEMA app, connexion FROM architect_interne;--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app, connexion FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO architect_app, architect_interne;--> statement-breakpoint
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA connexion TO architect_auth, architect_interne;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.uuid_v7(), app.sans_accents(text), app.compter_essai(text, text, int, interval, interval) TO architect_auth;--> statement-breakpoint
-- Outils internes : l'application ne les appelle pas directement.
REVOKE EXECUTE ON FUNCTION app.accord(uuid, text), app.accords_ecole(uuid), app.verifier_partie(), app.terminer_partie(), app.travail_rendu(), app.verifier_inscription() FROM architect_app;
