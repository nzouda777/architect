-- Suspendre ou rétablir un compte : l'administration seule, par une seule fonction. Avant, la règle `equipe_modifie` laissait le rôle « support »
-- changer l'état et la date d'effacement de n'importe quel compte, y compris celui d'un administrateur.
-- Compatible avec la version en ligne : aucune requête de l'application n'écrivait ces deux colonnes sous `architect_app`.
REVOKE UPDATE (status, erase_by) ON users FROM architect_app;--> statement-breakpoint

-- Rend « fait », « deja », « equipe » (retirer d'abord son rôle), « ferme » (compte en cours d'effacement) ou « refuse ».
CREATE FUNCTION app.changer_suspension(p_compte uuid, p_suspendre boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE etat text; prouve boolean;
BEGIN
  IF NOT app.equipe('administration') OR p_compte IS NULL OR p_compte = app.utilisateur() THEN RETURN 'refuse'; END IF;
  -- Le verrou fait attendre un rôle donné au même moment : sa clé étrangère touche la même ligne.
  SELECT u.status, u.email_verified INTO etat, prouve FROM users u WHERE u.id = p_compte FOR UPDATE;
  IF NOT FOUND THEN RETURN 'refuse'; END IF;
  IF etat = 'ferme' THEN RETURN 'ferme'; END IF;
  IF p_suspendre THEN
    IF EXISTS (SELECT 1 FROM staff_roles s WHERE s.user_id = p_compte AND s.revoked_at IS NULL) THEN RETURN 'equipe'; END IF;
    -- Même déjà suspendu : une session oubliée se ferme aussi.
    DELETE FROM sessions x WHERE x.user_id = p_compte;
    DELETE FROM family_devices x WHERE x.user_id = p_compte;
    IF etat = 'suspendu' THEN RETURN 'deja'; END IF;
    UPDATE users u SET status = 'suspendu', updated_at = now() WHERE u.id = p_compte;
  ELSE
    IF etat <> 'suspendu' THEN RETURN 'deja'; END IF;
    UPDATE users u SET status = CASE WHEN prouve THEN 'actif' ELSE 'invite' END, updated_at = now() WHERE u.id = p_compte;
  END IF;
  RETURN 'fait';
END $$;--> statement-breakpoint

GRANT CREATE ON SCHEMA app TO architect_interne;--> statement-breakpoint
ALTER FUNCTION app.changer_suspension(uuid, boolean) OWNER TO architect_interne;--> statement-breakpoint
REVOKE ALL ON FUNCTION app.changer_suspension(uuid, boolean) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION app.changer_suspension(uuid, boolean) TO architect_interne, architect_app;--> statement-breakpoint
REVOKE CREATE ON SCHEMA app FROM architect_interne;
