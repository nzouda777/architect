ALTER TABLE "accounts" DROP CONSTRAINT "accounts_sans_mot_de_passe";--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_mot_de_passe" CHECK (("accounts"."provider_id" = 'credential') = ("accounts"."password" is not null));--> statement-breakpoint

-- Un élève dit seulement « je suis prêt ». Son pseudo, sa place en finale et la vérification de son score ne lui appartiennent pas.
CREATE FUNCTION app.garder_inscription() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user = 'architect_app' AND app.acteur() = 'eleve' AND (to_jsonb(NEW) - 'ready_at') <> (to_jsonb(OLD) - 'ready_at') THEN
    RAISE EXCEPTION 'Un élève ne change pas son inscription' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.garder_inscription() FROM PUBLIC;--> statement-breakpoint
CREATE TRIGGER tournament_entries_garde BEFORE UPDATE ON tournament_entries FOR EACH ROW EXECUTE FUNCTION app.garder_inscription();
