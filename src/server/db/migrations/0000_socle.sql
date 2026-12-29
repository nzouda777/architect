-- Rôles, schémas et fonctions dont les tables ont besoin.
-- Les rôles de connexion sont créés SANS mot de passe : ils ne peuvent pas se connecter avant `pnpm db:migrate --roles`,
-- qui prend le mot de passe dans DATABASE_URL et DATABASE_URL_AUTH. Aucun mot de passe dans Git.

DO $$
DECLARE r text;
BEGIN
  -- architect_app : l'application. architect_auth : Better Auth et l'entrée des élèves.
  -- architect_interne : possède les fonctions de contrôle, ne se connecte jamais.
  FOREACH r IN ARRAY ARRAY['architect_app', 'architect_auth', 'architect_interne'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOINHERIT NOCREATEDB NOCREATEROLE %s', r, CASE r WHEN 'architect_interne' THEN 'NOLOGIN' ELSE 'LOGIN' END);
    END IF;
  END LOOP;
  -- Refus net si un rôle existant contourne la RLS.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('architect_app', 'architect_auth', 'architect_interne') AND (rolsuper OR rolbypassrls)) THEN
    RAISE EXCEPTION 'Un rôle de l''application contourne la RLS';
  END IF;
END $$;--> statement-breakpoint

-- Le rôle de migration doit pouvoir donner les fonctions à architect_interne.
DO $$ BEGIN EXECUTE format('GRANT architect_interne TO %I WITH INHERIT TRUE, SET TRUE', current_user); END $$;--> statement-breakpoint

CREATE SCHEMA app;--> statement-breakpoint
CREATE SCHEMA connexion;--> statement-breakpoint
REVOKE ALL ON SCHEMA app, connexion FROM PUBLIC;--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM PUBLIC;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO architect_app, architect_auth, architect_interne;--> statement-breakpoint
GRANT USAGE ON SCHEMA app TO architect_app, architect_auth, architect_interne;--> statement-breakpoint
GRANT USAGE ON SCHEMA connexion TO architect_auth, architect_interne;--> statement-breakpoint

-- UUID v7 : trié par date, non devinable (74 bits aléatoires). Marche avant Postgres 18.
CREATE FUNCTION app.uuid_v7() RETURNS uuid LANGUAGE sql VOLATILE PARALLEL SAFE AS $$
  SELECT encode(
    set_bit(set_bit(
      overlay(uuid_send(gen_random_uuid()) PLACING substring(int8send(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3) FROM 1 FOR 6),
      52, 1), 53, 1), 'hex')::uuid
$$;--> statement-breakpoint

-- Recherche sans accents, sans extension. « Forêt » et « foret » se trouvent.
CREATE FUNCTION app.sans_accents(texte text) RETURNS text LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT replace(replace(translate(lower(texte), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿÀÂÄÁÃÅÇÉÈÊËÍÌÎÏÑÓÒÔÖÕÚÙÛÜÝ’', 'aaaaaaceeeeiiiinooooouuuuyyaaaaaaceeeeiiiinooooouuuuy'''), 'œ', 'oe'), 'Œ', 'oe')
$$;--> statement-breakpoint

-- Identité posée par la transaction (voir src/server/db/identite.ts). Vide = personne.
CREATE FUNCTION app.acteur() RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $$ SELECT nullif(current_setting('app.acteur', true), '') $$;--> statement-breakpoint
CREATE FUNCTION app.espace() RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $$ SELECT nullif(current_setting('app.espace', true), '') $$;--> statement-breakpoint
CREATE FUNCTION app.motif() RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $$ SELECT nullif(btrim(current_setting('app.motif', true)), '') $$;--> statement-breakpoint
CREATE FUNCTION app.eleve() RETURNS uuid LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN app.acteur() = 'eleve' THEN nullif(current_setting('app.identite', true), '')::uuid END
$$;--> statement-breakpoint
CREATE FUNCTION app.utilisateur() RETURNS uuid LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN app.acteur() IN ('adulte', 'equipe') THEN nullif(current_setting('app.identite', true), '')::uuid END
$$;--> statement-breakpoint
CREATE FUNCTION app.systeme() RETURNS boolean LANGUAGE sql STABLE PARALLEL SAFE AS $$ SELECT coalesce(app.acteur() = 'systeme', false) $$;
