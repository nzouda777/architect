ALTER TABLE "game_templates" ADD COLUMN "only_grade" smallint;--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "difficulty" text DEFAULT 'meme' NOT NULL;--> statement-breakpoint
ALTER TABLE "game_templates" ADD CONSTRAINT "game_templates_only_grade_ck" CHECK ("game_templates"."only_grade" between 1 and 6);--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_difficulty_ck" CHECK ("assignments"."difficulty" in ('meme', 'adaptee'));--> statement-breakpoint
-- Une décision prise à la main avant cette version n'avait pas toujours sa date.
UPDATE appeals SET decided_at = CASE status WHEN 'ouverte' THEN NULL ELSE coalesce(decided_at, now()) END WHERE (status = 'ouverte') <> (decided_at IS NULL);--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_decision_ck" CHECK (("appeals"."status" = 'ouverte') = ("appeals"."decided_at" is null));--> statement-breakpoint

-- ============================================================ 1. Trancher une contestation
-- L'équipe lit toujours les contestations avec la règle `equipe`. Elle ne les écrit plus à la main : une décision passe par la fonction, qui la note au journal.
REVOKE UPDATE ON appeals FROM architect_app;--> statement-breakpoint
GRANT SELECT, UPDATE (status, decided_by, decided_at) ON appeals TO architect_interne;--> statement-breakpoint
GRANT UPDATE (check_status, check_reason) ON tournament_entries TO architect_interne;--> statement-breakpoint
CREATE POLICY interne ON appeals TO architect_interne USING (true) WITH CHECK (true);--> statement-breakpoint
-- Administration seulement. Rend « fait », « deja » (une autre personne a tranché), « motif » (trois à trois cents caractères) ou « refuse ».
-- Accepter lève le refus du score : « ok » pendant le tournoi, « valide » après. Refuser laisse le score refusé.
-- Le journal garde qui, quand, pourquoi et l'état du score. Jamais le texte du parent ni un nom d'enfant.
CREATE FUNCTION app.trancher_contestation(p_contestation uuid, p_accepter boolean, p_motif text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c appeals%ROWTYPE; avant text; apres text;
BEGIN
  IF NOT app.equipe('administration') OR p_accepter IS NULL THEN RETURN 'refuse'; END IF;
  IF char_length(btrim(coalesce(p_motif, ''))) NOT BETWEEN 3 AND 300 THEN RETURN 'motif'; END IF;
  SELECT * INTO c FROM appeals a WHERE a.id = p_contestation FOR UPDATE;
  IF NOT FOUND THEN RETURN 'refuse'; END IF;
  IF c.status <> 'ouverte' THEN RETURN 'deja'; END IF;
  SELECT e.check_status, CASE WHEN p_accepter AND e.check_status IN ('refuse', 'a_verifier') THEN CASE t.status WHEN 'termine' THEN 'valide' ELSE 'ok' END ELSE e.check_status END
    INTO avant, apres FROM tournament_entries e JOIN leagues l ON l.id = e.league_id JOIN tournaments t ON t.id = l.tournament_id WHERE e.id = c.entry_id FOR UPDATE OF e;
  IF apres <> avant THEN
    UPDATE tournament_entries e SET check_status = apres, check_reason = CASE WHEN apres = 'ok' THEN NULL ELSE e.check_reason END WHERE e.id = c.entry_id;
  END IF;
  UPDATE appeals a SET status = CASE WHEN p_accepter THEN 'acceptee' ELSE 'refusee' END, decided_by = app.utilisateur(), decided_at = now() WHERE a.id = c.id;
  INSERT INTO audit_log (actor_kind, actor_id, action, reason, target_kind, target_id, before, after)
  VALUES ('equipe', app.utilisateur(), CASE WHEN p_accepter THEN 'contestation_acceptee' ELSE 'contestation_refusee' END, btrim(p_motif), 'contestation', c.id,
    jsonb_build_object('inscription', c.entry_id, 'score', avant), jsonb_build_object('inscription', c.entry_id, 'score', apres));
  RETURN 'fait';
END $$;--> statement-breakpoint

-- ============================================================ 2. L'équipe écrit une nouvelle à un adulte
-- Jamais à un élève : seule sa classe lui écrit.
CREATE POLICY equipe_ajoute ON notifications FOR INSERT TO architect_app WITH CHECK (
  (SELECT app.equipe('administration', 'relecture', 'support')) AND student_id IS NULL AND user_id IS NOT NULL AND kind IN ('message', 'jeu_ia', 'ligue', 'compte', 'paiement'));--> statement-breakpoint

GRANT CREATE ON SCHEMA app TO architect_interne;--> statement-breakpoint
ALTER FUNCTION app.trancher_contestation(uuid, boolean, text) OWNER TO architect_interne;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.trancher_contestation(uuid, boolean, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.trancher_contestation(uuid, boolean, text) TO architect_interne, architect_app;--> statement-breakpoint
REVOKE CREATE ON SCHEMA app FROM architect_interne;
