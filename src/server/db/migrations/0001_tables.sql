CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_sans_mot_de_passe" CHECK ("accounts"."password" is null)
);
--> statement-breakpoint
CREATE TABLE "auth_rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "auth_rate_limits_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "integrations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"token_encrypted" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "integrations_provider_ck" CHECK ("integrations"."provider" in ('google_drive', 'google_classroom', 'canva'))
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"kind" text NOT NULL,
	"email" text NOT NULL,
	"school_id" uuid,
	"student_id" uuid,
	"staff_role" text,
	"invited_by" uuid,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'envoyee' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_sent_at" timestamp with time zone,
	"answered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitations_kind_ck" CHECK ("invitations"."kind" in ('enseignant', 'direction', 'parent', 'equipe')),
	CONSTRAINT "invitations_status_ck" CHECK ("invitations"."status" in ('envoyee', 'acceptee', 'refusee', 'annulee')),
	CONSTRAINT "invitations_cible_ck" CHECK (case "invitations"."kind" when 'parent' then "invitations"."student_id" is not null when 'equipe' then "invitations"."staff_role" is not null else "invitations"."school_id" is not null end)
);
--> statement-breakpoint
CREATE TABLE "memberships" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"school_id" uuid NOT NULL,
	"role" text NOT NULL,
	"status" text DEFAULT 'actif' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "memberships_role_ck" CHECK ("memberships"."role" in ('enseignant', 'direction')),
	CONSTRAINT "memberships_status_ck" CHECK ("memberships"."status" in ('invite', 'actif', 'retire'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"token" text NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"device_label" text,
	"region" text,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "staff_roles" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"granted_by" uuid,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_roles_role_ck" CHECK ("staff_roles"."role" in ('administration', 'relecture', 'support', 'finance'))
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" uuid NOT NULL,
	"verified" boolean DEFAULT true,
	"failed_verification_count" integer DEFAULT 0,
	"locked_until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"email_preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"home_blocks" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"two_factor_enabled" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"email_canonical" text,
	"display_name" text,
	"locale" text DEFAULT 'fr-CA' NOT NULL,
	"status" text DEFAULT 'actif' NOT NULL,
	"last_seen_at" timestamp with time zone,
	"erase_by" timestamp with time zone,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_email_canonical_unique" UNIQUE("email_canonical"),
	CONSTRAINT "users_status_ck" CHECK ("users"."status" in ('invite', 'actif', 'suspendu', 'ferme')),
	CONSTRAINT "users_locale_ck" CHECK ("users"."locale" in ('fr-CA', 'en-CA')),
	CONSTRAINT "users_email_ck" CHECK ("users"."email" = lower("users"."email") and char_length("users"."email") <= 254),
	CONSTRAINT "users_name_len" CHECK (char_length("users"."name") between 0 and 120)
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_codes" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"code" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_codes_code_unique" UNIQUE("code"),
	CONSTRAINT "class_codes_code_ck" CHECK ("class_codes"."code" ~ '^[A-Z]{3,12}-(\d{4}|28)$')
);
--> statement-breakpoint
CREATE TABLE "class_group_members" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"group_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"student_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "class_groups" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "class_groups_id_class_uq" UNIQUE("id","class_id"),
	CONSTRAINT "class_groups_name_len" CHECK (char_length("class_groups"."name") between 1 and 60)
);
--> statement-breakpoint
CREATE TABLE "class_teachers" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classes" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"school_id" uuid,
	"name" text NOT NULL,
	"grade" smallint,
	"subjects" text[] DEFAULT '{}'::text[] NOT NULL,
	"program" text DEFAULT 'QC' NOT NULL,
	"school_year" text NOT NULL,
	"kind" text DEFAULT 'classe' NOT NULL,
	"created_by" uuid,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "classes_name_len" CHECK (char_length("classes"."name") between 1 and 60),
	CONSTRAINT "classes_grade_ck" CHECK ("classes"."grade" between 1 and 6),
	CONSTRAINT "classes_program_ck" CHECK ("classes"."program" in ('QC', 'ON', 'NB', 'autre')),
	CONSTRAINT "classes_kind_ck" CHECK ("classes"."kind" in ('classe', 'soutien')),
	CONSTRAINT "classes_school_year_ck" CHECK ("classes"."school_year" ~ '^\d{4}-\d{4}$')
);
--> statement-breakpoint
CREATE TABLE "consent_requests" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"class_id" uuid,
	"version_id" uuid NOT NULL,
	"requested_by" uuid,
	"parent_email" text,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'envoyee' NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_reminder_at" timestamp with time zone,
	"answered_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_requests_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "consent_requests_status_ck" CHECK ("consent_requests"."status" in ('envoyee', 'acceptee', 'refusee', 'annulee'))
);
--> statement-breakpoint
CREATE TABLE "consent_versions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"version" integer NOT NULL,
	"texts" jsonb NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consent_versions_version_unique" UNIQUE("version")
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"request_id" uuid,
	"scope" text NOT NULL,
	"granted" boolean NOT NULL,
	"signer_name" text NOT NULL,
	"signer_user_id" uuid,
	"signed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consents_scope_ck" CHECK ("consents"."scope" in ('compte', 'tournois', 'partage')),
	CONSTRAINT "consents_signer_name_len" CHECK (char_length("consents"."signer_name") between 1 and 120)
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"left_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrollments_uq" UNIQUE("class_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "guardianships" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"relation" text,
	"is_primary" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guardianships_relation_ck" CHECK ("guardianships"."relation" in ('mere', 'pere', 'tuteur'))
);
--> statement-breakpoint
CREATE TABLE "import_rows" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"import_id" uuid NOT NULL,
	"line_number" integer NOT NULL,
	"first_name" text NOT NULL,
	"last_initial" text NOT NULL,
	"class_name" text NOT NULL,
	"teacher_name" text,
	"problem" text,
	"correction" jsonb,
	CONSTRAINT "import_rows_problem_ck" CHECK ("import_rows"."problem" in ('classe_inconnue', 'doublon', 'prenom_manquant', 'enseignant_inconnu'))
);
--> statement-breakpoint
CREATE TABLE "imports" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"school_id" uuid NOT NULL,
	"created_by" uuid,
	"file_name" text NOT NULL,
	"status" text DEFAULT 'a_verifier' NOT NULL,
	"imported_at" timestamp with time zone,
	"erase_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "imports_status_ck" CHECK ("imports"."status" in ('a_verifier', 'importe', 'annule'))
);
--> statement-breakpoint
CREATE TABLE "play_limits" (
	"student_id" uuid PRIMARY KEY NOT NULL,
	"school_day_minutes" smallint,
	"weekend_minutes" smallint,
	"not_before" time,
	"not_after" time,
	"bonus_on" date,
	"bonus_minutes" smallint DEFAULT 0 NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "play_limits_minutes_ck" CHECK ("play_limits"."school_day_minutes" between 5 and 240 and "play_limits"."weekend_minutes" between 5 and 480 and "play_limits"."bonus_minutes" between 0 and 60),
	CONSTRAINT "play_limits_heures_ck" CHECK ("play_limits"."not_before" < "play_limits"."not_after")
);
--> statement-breakpoint
CREATE TABLE "school_domains" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"school_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_domains_domain_unique" UNIQUE("domain"),
	CONSTRAINT "school_domains_domain_ck" CHECK ("school_domains"."domain" = lower("school_domains"."domain"))
);
--> statement-breakpoint
CREATE TABLE "school_followups" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"school_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"body" text,
	"happened_on" date NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_followups_kind_ck" CHECK ("school_followups"."kind" in ('appel', 'evaluation_vie_privee', 'prolongation', 'note')),
	CONSTRAINT "school_followups_body_len" CHECK (char_length("school_followups"."body") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"name" text NOT NULL,
	"province" text NOT NULL,
	"billing_address" text,
	"billing_email" text,
	"school_year" text DEFAULT 'aout_juin' NOT NULL,
	"join_code" text,
	"status" text DEFAULT 'prospect' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schools_join_code_unique" UNIQUE("join_code"),
	CONSTRAINT "schools_name_len" CHECK (char_length("schools"."name") between 1 and 160),
	CONSTRAINT "schools_province_ck" CHECK ("schools"."province" in ('QC', 'ON', 'NB', 'AB', 'BC', 'MB', 'NL', 'NS', 'NT', 'NU', 'PE', 'SK', 'YT')),
	CONSTRAINT "schools_school_year_ck" CHECK ("schools"."school_year" in ('aout_juin', 'septembre_juin')),
	CONSTRAINT "schools_join_code_ck" CHECK ("schools"."join_code" ~ '^[A-Z0-9]{4,8}(-[A-Z0-9]{4,8}){1,3}$'),
	CONSTRAINT "schools_status_ck" CHECK ("schools"."status" in ('prospect', 'active', 'fermee'))
);
--> statement-breakpoint
CREATE TABLE "student_credentials" (
	"student_id" uuid PRIMARY KEY NOT NULL,
	"image_hash" text,
	"card_hash" text,
	"card_issued_at" timestamp with time zone,
	"failed_image_count" smallint DEFAULT 0 NOT NULL,
	"image_locked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_credentials_card_hash_unique" UNIQUE("card_hash"),
	CONSTRAINT "student_credentials_failed_ck" CHECK ("student_credentials"."failed_image_count" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "student_sessions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"method" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "student_sessions_method_ck" CHECK ("student_sessions"."method" in ('image', 'carte', 'parent')),
	CONSTRAINT "student_sessions_duree_ck" CHECK ("student_sessions"."expires_at" <= "student_sessions"."created_at" + interval '12 hours')
);
--> statement-breakpoint
CREATE TABLE "student_settings" (
	"student_id" uuid PRIMARY KEY NOT NULL,
	"read_aloud" boolean DEFAULT false NOT NULL,
	"easy_letters" boolean DEFAULT false NOT NULL,
	"high_contrast" boolean DEFAULT false NOT NULL,
	"less_motion" boolean DEFAULT false NOT NULL,
	"extra_time" boolean DEFAULT false NOT NULL,
	"sounds" boolean DEFAULT true NOT NULL,
	"text_size" text DEFAULT 'normale' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_settings_text_size_ck" CHECK ("student_settings"."text_size" in ('normale', 'grande', 'tres_grande'))
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"first_name" text NOT NULL,
	"last_initial" text DEFAULT '' NOT NULL,
	"grade" smallint NOT NULL,
	"school_id" uuid,
	"pseudo" text,
	"avatar" jsonb,
	"origin" text NOT NULL,
	"created_by" uuid,
	"last_active_at" timestamp with time zone,
	"erase_by" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "students_first_name_len" CHECK (char_length("students"."first_name") between 1 and 40),
	CONSTRAINT "students_last_initial_ck" CHECK (char_length("students"."last_initial") <= 4),
	CONSTRAINT "students_grade_ck" CHECK ("students"."grade" between 1 and 6),
	CONSTRAINT "students_origin_ck" CHECK ("students"."origin" in ('classe', 'famille', 'import'))
);
--> statement-breakpoint
CREATE TABLE "teacher_notes" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"author_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"body" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teacher_notes_body_len" CHECK (char_length("teacher_notes"."body") between 0 and 2000)
);
--> statement-breakpoint
CREATE TABLE "course_files" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"course_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"kind" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_files_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "course_files_kind_ck" CHECK ("course_files"."kind" in ('pdf', 'docx', 'pptx', 'jpg', 'png')),
	CONSTRAINT "course_files_size_ck" CHECK ("course_files"."size_bytes" between 1 and 20971520)
);
--> statement-breakpoint
CREATE TABLE "course_sentences" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"course_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "course_sentences_body_len" CHECK (char_length("course_sentences"."body") between 1 and 2000)
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"subject" text NOT NULL,
	"grade" smallint,
	"status" text DEFAULT 'brouillon' NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_title_len" CHECK (char_length("courses"."title") between 1 and 160),
	CONSTRAINT "courses_grade_ck" CHECK ("courses"."grade" between 1 and 6),
	CONSTRAINT "courses_subject_ck" CHECK ("courses"."subject" in ('francais', 'mathematique', 'sciences', 'univers_social', 'anglais', 'logique')),
	CONSTRAINT "courses_status_ck" CHECK ("courses"."status" in ('brouillon', 'analyse', 'pret', 'echec'))
);
--> statement-breakpoint
CREATE TABLE "exports" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"game_id" uuid,
	"kind" text NOT NULL,
	"format" text NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"file_name" text NOT NULL,
	"pages" smallint,
	"storage_key" text,
	"status" text DEFAULT 'en_cours' NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exports_kind_ck" CHECK ("exports"."kind" in ('fiche', 'cartes', 'diplomes', 'cartons', 'tableau', 'cartes_memoire', 'agenda', 'resultats', 'bilan')),
	CONSTRAINT "exports_format_ck" CHECK ("exports"."format" in ('docx', 'pptx', 'pdf', 'google_docs', 'canva', 'csv', 'xlsx')),
	CONSTRAINT "exports_status_ck" CHECK ("exports"."status" in ('en_cours', 'pret', 'echec'))
);
--> statement-breakpoint
CREATE TABLE "game_items" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"game_version_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"prompt" text NOT NULL,
	"answer" jsonb NOT NULL,
	"choices" jsonb,
	"explanation" text,
	"teacher_tip" text,
	"sentence_id" uuid,
	"source_text" text,
	"by_ai" boolean DEFAULT false NOT NULL,
	"validated_at" timestamp with time zone,
	CONSTRAINT "game_items_source_ck" CHECK (not "game_items"."by_ai" or "game_items"."source_text" is not null)
);
--> statement-breakpoint
CREATE TABLE "game_template_versions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"template_slug" text NOT NULL,
	"version" integer NOT NULL,
	"status" text DEFAULT 'brouillon' NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_template_versions_status_ck" CHECK ("game_template_versions"."status" in ('brouillon', 'en_service', 'retiree'))
);
--> statement-breakpoint
CREATE TABLE "game_templates" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"island_name" text NOT NULL,
	"subjects_label" text NOT NULL,
	"archipelago" smallint NOT NULL,
	"position" smallint NOT NULL,
	"ai_need" text,
	"ai_limits" text,
	"status" text DEFAULT 'actif' NOT NULL,
	"offered_to_teachers" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_templates_status_ck" CHECK ("game_templates"."status" in ('actif', 'desactive'))
);
--> statement-breakpoint
CREATE TABLE "game_versions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"game_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"template_version_id" uuid,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"validated_by" uuid,
	"validated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_versions_id_game_uq" UNIQUE("id","game_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"owner_id" uuid,
	"template_slug" text NOT NULL,
	"course_id" uuid,
	"title" text NOT NULL,
	"subject" text NOT NULL,
	"grade" smallint,
	"skill_slug" text,
	"minutes" smallint,
	"origin" text DEFAULT 'manuel' NOT NULL,
	"status" text DEFAULT 'brouillon' NOT NULL,
	"deleted_at" timestamp with time zone,
	"search_text" text GENERATED ALWAYS AS (app.sans_accents(title)) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "games_title_len" CHECK (char_length("games"."title") between 1 and 160),
	CONSTRAINT "games_grade_ck" CHECK ("games"."grade" between 1 and 6),
	CONSTRAINT "games_subject_ck" CHECK ("games"."subject" in ('francais', 'mathematique', 'sciences', 'univers_social', 'anglais', 'logique')),
	CONSTRAINT "games_origin_ck" CHECK ("games"."origin" in ('ia', 'manuel', 'import')),
	CONSTRAINT "games_status_ck" CHECK ("games"."status" in ('brouillon', 'a_relire', 'pret', 'retire'))
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"owner_id" uuid,
	"class_id" uuid,
	"course_id" uuid,
	"title" text NOT NULL,
	"subject" text NOT NULL,
	"grade" smallint,
	"minutes" smallint,
	"pages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"summary" text,
	"materials" text,
	"sequence_title" text,
	"status" text DEFAULT 'brouillon' NOT NULL,
	"visible_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lessons_title_len" CHECK (char_length("lessons"."title") between 1 and 160),
	CONSTRAINT "lessons_grade_ck" CHECK ("lessons"."grade" between 1 and 6),
	CONSTRAINT "lessons_subject_ck" CHECK ("lessons"."subject" in ('francais', 'mathematique', 'sciences', 'univers_social', 'anglais', 'logique')),
	CONSTRAINT "lessons_status_ck" CHECK ("lessons"."status" in ('brouillon', 'programmee', 'visible', 'terminee'))
);
--> statement-breakpoint
CREATE TABLE "library_items" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"game_id" uuid NOT NULL,
	"shared_by" uuid,
	"author_label" text NOT NULL,
	"purpose" text,
	"subject_label" text NOT NULL,
	"to_check" text,
	"status" text DEFAULT 'en_attente' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "library_items_status_ck" CHECK ("library_items"."status" in ('en_attente', 'publie', 'correction', 'refuse', 'retire')),
	CONSTRAINT "library_items_to_check_ck" CHECK ("library_items"."to_check" in ('exactitude', 'orthographe', 'droit_images', 'niveau'))
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"library_item_id" uuid NOT NULL,
	"reviewer_id" uuid,
	"decision" text NOT NULL,
	"checklist" jsonb NOT NULL,
	"item_notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_decision_ck" CHECK ("reviews"."decision" in ('publie', 'correction', 'refuse'))
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"position" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignment_targets" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"completed_at" timestamp with time zone,
	"best_points" smallint,
	"max_points" smallint,
	"reminded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignment_targets_points_ck" CHECK ("assignment_targets"."best_points" between 0 and "assignment_targets"."max_points")
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"created_by" uuid,
	"kind" text DEFAULT 'defi' NOT NULL,
	"title" text NOT NULL,
	"instructions" text,
	"game_id" uuid,
	"lesson_id" uuid,
	"group_id" uuid,
	"audience" text DEFAULT 'classe' NOT NULL,
	"status" text DEFAULT 'brouillon' NOT NULL,
	"opens_at" timestamp with time zone,
	"due_at" timestamp with time zone,
	"max_attempts" smallint,
	"show_lesson_first" boolean DEFAULT true NOT NULL,
	"remind_day_before" boolean DEFAULT false NOT NULL,
	"sequence_title" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assignments_id_class_uq" UNIQUE("id","class_id"),
	CONSTRAINT "assignments_title_len" CHECK (char_length("assignments"."title") between 1 and 160),
	CONSTRAINT "assignments_kind_ck" CHECK ("assignments"."kind" in ('defi', 'quiz', 'texte')),
	CONSTRAINT "assignments_audience_ck" CHECK ("assignments"."audience" in ('classe', 'groupe', 'eleves')),
	CONSTRAINT "assignments_status_ck" CHECK ("assignments"."status" in ('brouillon', 'programme', 'ouvert', 'termine')),
	CONSTRAINT "assignments_dates_ck" CHECK ("assignments"."opens_at" < "assignments"."due_at"),
	CONSTRAINT "assignments_jeu_ck" CHECK ("assignments"."kind" = 'texte' or "assignments"."game_id" is not null),
	CONSTRAINT "assignments_max_attempts_ck" CHECK ("assignments"."max_attempts" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "attempt_events" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"kind" text NOT NULL,
	"game_item_id" uuid,
	"answer" jsonb,
	"correct" boolean,
	"first_try" boolean DEFAULT true NOT NULL,
	"points" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attempt_events_kind_ck" CHECK ("attempt_events"."kind" in ('reponse', 'indice', 'bonus', 'aide')),
	CONSTRAINT "attempt_events_points_ck" CHECK ("attempt_events"."points" in (0, 5, 10))
);
--> statement-breakpoint
CREATE TABLE "attempts" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"game_version_id" uuid NOT NULL,
	"context" text NOT NULL,
	"class_id" uuid,
	"assignment_id" uuid,
	"tournament_id" uuid,
	"team_id" uuid,
	"mode" text DEFAULT 'seul' NOT NULL,
	"status" text DEFAULT 'en_cours' NOT NULL,
	"offline" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"duration_seconds" integer,
	"points" smallint DEFAULT 0 NOT NULL,
	"max_points" smallint NOT NULL,
	"first_try_correct" smallint DEFAULT 0 NOT NULL,
	"item_count" smallint NOT NULL,
	"check_status" text DEFAULT 'ok' NOT NULL,
	"check_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attempts_context_ck" CHECK ("attempts"."context" in ('classe', 'maison', 'tournoi')),
	CONSTRAINT "attempts_mode_ck" CHECK ("attempts"."mode" in ('seul', 'equipe', 'tableau')),
	CONSTRAINT "attempts_status_ck" CHECK ("attempts"."status" in ('en_cours', 'terminee', 'abandonnee')),
	CONSTRAINT "attempts_check_status_ck" CHECK ("attempts"."check_status" in ('ok', 'a_verifier', 'valide', 'refuse')),
	CONSTRAINT "attempts_contexte_ck" CHECK (("attempts"."context" = 'maison' and "attempts"."class_id" is null and "attempts"."assignment_id" is null and "attempts"."tournament_id" is null) or "attempts"."context" = 'classe' or ("attempts"."context" = 'tournoi' and "attempts"."tournament_id" is not null)),
	CONSTRAINT "attempts_tournoi_en_ligne_ck" CHECK ("attempts"."context" <> 'tournoi' or not "attempts"."offline"),
	CONSTRAINT "attempts_points_ck" CHECK ("attempts"."points" between 0 and "attempts"."max_points" and "attempts"."points" % 5 = 0),
	CONSTRAINT "attempts_reussite_ck" CHECK ("attempts"."first_try_correct" between 0 and "attempts"."item_count"),
	CONSTRAINT "attempts_fin_ck" CHECK (("attempts"."status" = 'terminee') = ("attempts"."finished_at" is not null)),
	CONSTRAINT "attempts_duree_ck" CHECK ("attempts"."duration_seconds" between 0 and 86400)
);
--> statement-breakpoint
CREATE TABLE "board_sessions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid,
	"host_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"assignment_id" uuid,
	"current_question" smallint DEFAULT 1 NOT NULL,
	"estimates" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"submission_id" uuid NOT NULL,
	"author_id" uuid,
	"ideas" text,
	"sentences" text,
	"message" text DEFAULT '' NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_ideas_ck" CHECK ("feedback"."ideas" in ('a_revoir', 'bien', 'tres_bien')),
	CONSTRAINT "feedback_sentences_ck" CHECK ("feedback"."sentences" in ('a_revoir', 'bien', 'tres_bien')),
	CONSTRAINT "feedback_message_len" CHECK (char_length("feedback"."message") between 0 and 1000)
);
--> statement-breakpoint
CREATE TABLE "lesson_reads" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"lesson_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plan_items" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"day" date NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"lesson_id" uuid,
	"assignment_id" uuid,
	"by_ai" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_items_title_len" CHECK (char_length("plan_items"."title") between 1 and 120)
);
--> statement-breakpoint
CREATE TABLE "play_time" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"day" date NOT NULL,
	"class_id" uuid,
	"activity" text NOT NULL,
	"minutes" smallint NOT NULL,
	CONSTRAINT "play_time_uq" UNIQUE NULLS NOT DISTINCT("student_id","day","class_id","activity"),
	CONSTRAINT "play_time_activity_ck" CHECK ("play_time"."activity" in ('jeu', 'lecon')),
	CONSTRAINT "play_time_minutes_ck" CHECK ("play_time"."minutes" between 0 and 1440)
);
--> statement-breakpoint
CREATE TABLE "skill_history" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"skill_slug" text,
	"class_id" uuid,
	"week_start" date NOT NULL,
	"percent" smallint NOT NULL,
	CONSTRAINT "skill_history_uq" UNIQUE NULLS NOT DISTINCT("student_id","skill_slug","class_id","week_start"),
	CONSTRAINT "skill_history_percent_ck" CHECK ("skill_history"."percent" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "skill_progress" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"skill_slug" text NOT NULL,
	"class_id" uuid,
	"percent" smallint NOT NULL,
	"frequent_error" text,
	"error_example" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skill_progress_uq" UNIQUE NULLS NOT DISTINCT("student_id","skill_slug","class_id"),
	CONSTRAINT "skill_progress_percent_ck" CHECK ("skill_progress"."percent" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "student_insights" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"body" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_insights_body_len" CHECK (char_length("student_insights"."body") between 1 and 400)
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"version" smallint DEFAULT 1 NOT NULL,
	"body" text NOT NULL,
	"status" text DEFAULT 'rendu' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_body_len" CHECK (char_length("submissions"."body") between 1 and 5000),
	CONSTRAINT "submissions_status_ck" CHECK ("submissions"."status" in ('rendu', 'corrige', 'a_reprendre'))
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"team_id" uuid NOT NULL,
	"class_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"ready_at" timestamp with time zone,
	"clue" text,
	CONSTRAINT "team_members_uq" UNIQUE("team_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "team_messages" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"team_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"phrase_slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_phrases" (
	"slug" text PRIMARY KEY NOT NULL,
	"body" text NOT NULL,
	"position" smallint NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"class_id" uuid NOT NULL,
	"game_id" uuid,
	"assignment_id" uuid,
	"status" text DEFAULT 'attente' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "teams_id_class_uq" UNIQUE("id","class_id"),
	CONSTRAINT "teams_status_ck" CHECK ("teams"."status" in ('attente', 'en_jeu', 'terminee'))
);
--> statement-breakpoint
CREATE TABLE "weekly_reports" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"good_skill" text,
	"good_detail" text NOT NULL,
	"hard_skill" text,
	"hard_detail" text NOT NULL,
	"family_activity" text NOT NULL,
	"challenges_done" smallint NOT NULL,
	"challenges_total" smallint NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_reports_defis_ck" CHECK ("weekly_reports"."challenges_done" between 0 and "weekly_reports"."challenges_total"),
	CONSTRAINT "weekly_reports_lundi_ck" CHECK (extract(isodow from "weekly_reports"."week_start") = 1)
);
--> statement-breakpoint
CREATE TABLE "appeals" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"entry_id" uuid NOT NULL,
	"opened_by" uuid,
	"reason" text NOT NULL,
	"status" text DEFAULT 'ouverte' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appeals_reason_len" CHECK (char_length("appeals"."reason") between 1 and 1000),
	CONSTRAINT "appeals_status_ck" CHECK ("appeals"."status" in ('ouverte', 'acceptee', 'refusee'))
);
--> statement-breakpoint
CREATE TABLE "badges" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brick_ledger" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"delta" integer NOT NULL,
	"reason" text NOT NULL,
	"attempt_id" uuid,
	"house_item_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brick_ledger_reason_ck" CHECK ("brick_ledger"."reason" in ('partie', 'decor', 'depart', 'correction')),
	CONSTRAINT "brick_ledger_sens_ck" CHECK (case "brick_ledger"."reason" when 'partie' then "brick_ledger"."delta" > 0 and "brick_ledger"."attempt_id" is not null when 'decor' then "brick_ledger"."delta" < 0 and "brick_ledger"."house_item_id" is not null else true end)
);
--> statement-breakpoint
CREATE TABLE "house_catalog" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"bricks" smallint NOT NULL,
	"position" smallint NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "house_catalog_bricks_ck" CHECK ("house_catalog"."bricks" > 0)
);
--> statement-breakpoint
CREATE TABLE "house_items" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"item_slug" text NOT NULL,
	"placed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leagues" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"tournament_id" uuid NOT NULL,
	"grade" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leagues_grade_ck" CHECK ("leagues"."grade" between 1 and 6)
);
--> statement-breakpoint
CREATE TABLE "student_badges" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"badge_slug" text NOT NULL,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "titles" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"student_id" uuid NOT NULL,
	"tournament_id" uuid,
	"label" text NOT NULL,
	"period" text NOT NULL,
	"awarded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tournament_entries" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"league_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"pseudo" text NOT NULL,
	"finalist" boolean DEFAULT false NOT NULL,
	"ready_at" timestamp with time zone,
	"check_status" text DEFAULT 'ok' NOT NULL,
	"check_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tournament_entries_check_status_ck" CHECK ("tournament_entries"."check_status" in ('ok', 'a_verifier', 'valide', 'refuse')),
	CONSTRAINT "tournament_entries_check_reason_ck" CHECK ("tournament_entries"."check_reason" in ('score_inhabituel', 'double_compte'))
);
--> statement-breakpoint
CREATE TABLE "tournaments" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"name" text NOT NULL,
	"game_id" uuid NOT NULL,
	"class_id" uuid,
	"created_by" uuid,
	"display" text DEFAULT 'trois_premiers' NOT NULL,
	"reward" text DEFAULT 'badge' NOT NULL,
	"legal_opinion_at" timestamp with time zone,
	"status" text DEFAULT 'programme' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"final_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tournaments_name_len" CHECK (char_length("tournaments"."name") between 1 and 120),
	CONSTRAINT "tournaments_display_ck" CHECK ("tournaments"."display" in ('trois_premiers', 'equipes', 'aucun')),
	CONSTRAINT "tournaments_reward_ck" CHECK ("tournaments"."reward" in ('badge', 'bourse')),
	CONSTRAINT "tournaments_status_ck" CHECK ("tournaments"."status" in ('brouillon', 'programme', 'ouvert', 'termine')),
	CONSTRAINT "tournaments_dates_ck" CHECK ("tournaments"."starts_at" < "tournaments"."ends_at"),
	CONSTRAINT "tournaments_bourse_ck" CHECK ("tournaments"."reward" <> 'bourse' or "tournaments"."legal_opinion_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"message" text NOT NULL,
	"audiences" text[] NOT NULL,
	"commercial" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'brouillon' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "announcements_message_len" CHECK (char_length("announcements"."message") between 1 and 300),
	CONSTRAINT "announcements_status_ck" CHECK ("announcements"."status" in ('brouillon', 'programmee', 'retiree')),
	CONSTRAINT "announcements_dates_ck" CHECK ("announcements"."starts_at" < "announcements"."ends_at"),
	CONSTRAINT "announcements_audiences_ck" CHECK (cardinality("announcements"."audiences") > 0 and "announcements"."audiences" <@ array['enseignants', 'parents', 'ecoles', 'eleves']),
	CONSTRAINT "announcements_eleves_ck" CHECK (not ("announcements"."commercial" and 'eleves' = any ("announcements"."audiences")))
);
--> statement-breakpoint
CREATE TABLE "email_log" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"template" text NOT NULL,
	"user_id" uuid,
	"dedupe_key" text NOT NULL,
	"status" text DEFAULT 'a_envoyer' NOT NULL,
	"tries" smallint DEFAULT 0 NOT NULL,
	"provider_id" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_log_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "email_log_status_ck" CHECK ("email_log"."status" in ('a_envoyer', 'envoye', 'echec'))
);
--> statement-breakpoint
CREATE TABLE "help_votes" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"article" text NOT NULL,
	"helpful" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"thread_id" uuid NOT NULL,
	"sender_id" uuid,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_body_len" CHECK (char_length("messages"."body") between 1 and 4000)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid,
	"student_id" uuid,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"screen" text,
	"target_id" uuid,
	"dedupe_key" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "notifications_kind_ck" CHECK ("notifications"."kind" in ('defi', 'badge', 'ligue', 'correction', 'message', 'jeu_ia', 'carte_bloquee', 'compte', 'paiement')),
	CONSTRAINT "notifications_destinataire_ck" CHECK (num_nonnulls("notifications"."user_id", "notifications"."student_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"reported_by" uuid,
	"status" text DEFAULT 'ouvert' NOT NULL,
	"handled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reports_reason_len" CHECK (char_length("reports"."reason") between 1 and 1000),
	CONSTRAINT "reports_target_kind_ck" CHECK ("reports"."target_kind" in ('fil', 'jeu', 'bibliotheque')),
	CONSTRAINT "reports_status_ck" CHECK ("reports"."status" in ('ouvert', 'traite'))
);
--> statement-breakpoint
CREATE TABLE "support_messages" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"from_staff" boolean DEFAULT false NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_messages_body_len" CHECK (char_length("support_messages"."body") between 1 and 5000)
);
--> statement-breakpoint
CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"contact_role" text DEFAULT 'autre' NOT NULL,
	"subject" text NOT NULL,
	"source" text DEFAULT 'contact' NOT NULL,
	"priority" text DEFAULT 'normale' NOT NULL,
	"status" text DEFAULT 'nouveau' NOT NULL,
	"internal_note" text,
	"assigned_to" uuid,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_tickets_subject_len" CHECK (char_length("support_tickets"."subject") between 1 and 200),
	CONSTRAINT "support_tickets_contact_role_ck" CHECK ("support_tickets"."contact_role" in ('enseignant', 'direction', 'parent', 'autre')),
	CONSTRAINT "support_tickets_source_ck" CHECK ("support_tickets"."source" in ('contact', 'compte', 'soumission', 'confidentialite', 'adresse_refusee')),
	CONSTRAINT "support_tickets_priority_ck" CHECK ("support_tickets"."priority" in ('normale', 'urgente')),
	CONSTRAINT "support_tickets_status_ck" CHECK ("support_tickets"."status" in ('nouveau', 'en_cours', 'clos'))
);
--> statement-breakpoint
CREATE TABLE "threads" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"kind" text DEFAULT 'prive' NOT NULL,
	"class_id" uuid NOT NULL,
	"teacher_id" uuid NOT NULL,
	"parent_id" uuid,
	"student_id" uuid,
	"subject" text,
	"last_message_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "threads_kind_ck" CHECK ("threads"."kind" in ('prive', 'classe')),
	CONSTRAINT "threads_membres_ck" CHECK (("threads"."kind" = 'prive') = ("threads"."parent_id" is not null and "threads"."student_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "billing_customers" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid,
	"school_id" uuid,
	"stripe_customer_id" text,
	"billing_email" text NOT NULL,
	"province" text NOT NULL,
	"postal_code" text,
	"payment_method" text,
	"card_brand" text,
	"card_last4" char(4),
	"card_exp_month" smallint,
	"card_exp_year" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "billing_customers_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "billing_customers_school_id_unique" UNIQUE("school_id"),
	CONSTRAINT "billing_customers_stripe_customer_id_unique" UNIQUE("stripe_customer_id"),
	CONSTRAINT "billing_customers_province_ck" CHECK ("billing_customers"."province" in ('QC', 'ON', 'NB', 'AB', 'BC', 'MB', 'NL', 'NS', 'NT', 'NU', 'PE', 'SK', 'YT')),
	CONSTRAINT "billing_customers_payment_method_ck" CHECK ("billing_customers"."payment_method" in ('carte', 'debit', 'facture')),
	CONSTRAINT "billing_customers_titulaire_ck" CHECK (num_nonnulls("billing_customers"."user_id", "billing_customers"."school_id") = 1),
	CONSTRAINT "billing_customers_last4_ck" CHECK ("billing_customers"."card_last4" ~ '^\d{4}$'),
	CONSTRAINT "billing_customers_mois_ck" CHECK ("billing_customers"."card_exp_month" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"number" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"subscription_id" uuid,
	"licence_id" uuid,
	"description" text NOT NULL,
	"period_start" date,
	"period_end" date,
	"subtotal_cents" integer NOT NULL,
	"credit_cents" integer DEFAULT 0 NOT NULL,
	"gst_cents" integer DEFAULT 0 NOT NULL,
	"qst_cents" integer DEFAULT 0 NOT NULL,
	"hst_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer NOT NULL,
	"currency" text DEFAULT 'CAD' NOT NULL,
	"province" text NOT NULL,
	"purchase_order" text,
	"status" text DEFAULT 'ouverte' NOT NULL,
	"method" text,
	"card_last4" char(4),
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"stripe_invoice_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_number_unique" UNIQUE("number"),
	CONSTRAINT "invoices_stripe_invoice_id_unique" UNIQUE("stripe_invoice_id"),
	CONSTRAINT "invoices_currency_ck" CHECK ("invoices"."currency" in ('CAD')),
	CONSTRAINT "invoices_province_ck" CHECK ("invoices"."province" in ('QC', 'ON', 'NB', 'AB', 'BC', 'MB', 'NL', 'NS', 'NT', 'NU', 'PE', 'SK', 'YT')),
	CONSTRAINT "invoices_status_ck" CHECK ("invoices"."status" in ('ouverte', 'en_attente', 'payee', 'echec', 'remboursee', 'annulee')),
	CONSTRAINT "invoices_method_ck" CHECK ("invoices"."method" in ('carte', 'debit', 'virement')),
	CONSTRAINT "invoices_montants_ck" CHECK (least("invoices"."subtotal_cents", "invoices"."credit_cents", "invoices"."gst_cents", "invoices"."qst_cents", "invoices"."hst_cents", "invoices"."total_cents") >= 0),
	CONSTRAINT "invoices_total_ck" CHECK ("invoices"."total_cents" = "invoices"."subtotal_cents" - "invoices"."credit_cents" + "invoices"."gst_cents" + "invoices"."qst_cents" + "invoices"."hst_cents"),
	CONSTRAINT "invoices_payee_ck" CHECK ("invoices"."status" <> 'payee' or "invoices"."paid_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "licences" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"school_id" uuid NOT NULL,
	"seats" integer NOT NULL,
	"price_per_seat_cents" integer NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"status" text DEFAULT 'a_payer' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "licences_status_ck" CHECK ("licences"."status" in ('a_payer', 'active', 'annulee')),
	CONSTRAINT "licences_seats_ck" CHECK ("licences"."seats" > 0 and "licences"."price_per_seat_cents" >= 0),
	CONSTRAINT "licences_dates_ck" CHECK ("licences"."starts_on" < "licences"."ends_on")
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"school_name" text NOT NULL,
	"school_id" uuid,
	"province" text NOT NULL,
	"contact_name" text NOT NULL,
	"contact_email" text NOT NULL,
	"seats" integer NOT NULL,
	"subtotal_cents" integer NOT NULL,
	"tax_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"wants_demo" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'envoyee' NOT NULL,
	"valid_until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotes_province_ck" CHECK ("quotes"."province" in ('QC', 'ON', 'NB', 'AB', 'BC', 'MB', 'NL', 'NS', 'NT', 'NU', 'PE', 'SK', 'YT')),
	CONSTRAINT "quotes_status_ck" CHECK ("quotes"."status" in ('envoyee', 'acceptee', 'expiree')),
	CONSTRAINT "quotes_montants_ck" CHECK ("quotes"."seats" > 0 and "quotes"."total_cents" = "quotes"."subtotal_cents" + "quotes"."tax_cents")
);
--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"status" text DEFAULT 'demande' NOT NULL,
	"requested_by" uuid,
	"handled_by" uuid,
	"handled_at" timestamp with time zone,
	"stripe_refund_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_stripe_refund_id_unique" UNIQUE("stripe_refund_id"),
	CONSTRAINT "refunds_amount_ck" CHECK ("refunds"."amount_cents" > 0),
	CONSTRAINT "refunds_details_len" CHECK (char_length("refunds"."details") between 0 and 1000),
	CONSTRAINT "refunds_reason_ck" CHECK ("refunds"."reason" in ('change_avis', 'double_paiement', 'panne', 'autre')),
	CONSTRAINT "refunds_status_ck" CHECK ("refunds"."status" in ('demande', 'transmis', 'rembourse', 'refuse'))
);
--> statement-breakpoint
CREATE TABLE "stripe_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"invoice_id" uuid,
	"effect" text,
	"status" text DEFAULT 'recu' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "stripe_events_status_ck" CHECK ("stripe_events"."status" in ('recu', 'traite', 'echec'))
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"customer_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"interval" text NOT NULL,
	"price_cents" integer NOT NULL,
	"status" text DEFAULT 'incomplet' NOT NULL,
	"stripe_subscription_id" text,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"cancel_at" timestamp with time zone,
	"cancel_reason" text,
	"grace_until" timestamp with time zone,
	"next_retry_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id"),
	CONSTRAINT "subscriptions_plan_ck" CHECK ("subscriptions"."plan" in ('pro', 'famille')),
	CONSTRAINT "subscriptions_interval_ck" CHECK ("subscriptions"."interval" in ('mois', 'an')),
	CONSTRAINT "subscriptions_status_ck" CHECK ("subscriptions"."status" in ('incomplet', 'actif', 'echec', 'arrete')),
	CONSTRAINT "subscriptions_cancel_reason_ck" CHECK ("subscriptions"."cancel_reason" in ('prix', 'peu_utilise', 'manque', 'autre', 'ecole')),
	CONSTRAINT "subscriptions_price_ck" CHECK ("subscriptions"."price_cents" > 0),
	CONSTRAINT "subscriptions_periode_ck" CHECK ("subscriptions"."current_period_start" < "subscriptions"."current_period_end")
);
--> statement-breakpoint
CREATE TABLE "ai_jobs" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"course_id" uuid,
	"template_slug" text,
	"game_id" uuid,
	"submission_id" uuid,
	"status" text DEFAULT 'attente' NOT NULL,
	"fit" text,
	"fit_reason" text,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result" jsonb,
	"error_code" text,
	"tries" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_jobs_kind_ck" CHECK ("ai_jobs"."kind" in ('analyse', 'proposition', 'ligne', 'avis_correction', 'planification')),
	CONSTRAINT "ai_jobs_status_ck" CHECK ("ai_jobs"."status" in ('attente', 'en_cours', 'pret', 'valide', 'abandonne', 'echec')),
	CONSTRAINT "ai_jobs_fit_ck" CHECK ("ai_jobs"."fit" in ('tres_adapte', 'adapte', 'informations_manquantes'))
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"job_id" uuid,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cost_millicents" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_ck" CHECK (least("ai_usage"."input_tokens", "ai_usage"."output_tokens", "ai_usage"."cost_millicents") >= 0)
);
--> statement-breakpoint
CREATE TABLE "usage_counters" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"counter" text NOT NULL,
	"period_start" date NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_counters_counter_ck" CHECK ("usage_counters"."counter" in ('jeu_ia', 'export')),
	CONSTRAINT "usage_counters_used_ck" CHECK ("usage_counters"."used" >= 0)
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"reason" text,
	"target_kind" text,
	"target_id" uuid,
	"before" jsonb,
	"after" jsonb,
	"request_id" text,
	CONSTRAINT "audit_log_actor_kind_ck" CHECK ("audit_log"."actor_kind" in ('adulte', 'equipe', 'systeme'))
);
--> statement-breakpoint
CREATE TABLE "auth_events" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"space" text NOT NULL,
	"outcome" text NOT NULL,
	"reason" text NOT NULL,
	"user_id" uuid,
	"student_id" uuid,
	"email_hmac" text,
	"email_masked" text,
	"email_domain" text,
	"subject_label" text,
	"network_hmac" text,
	"network_prefix" text,
	"country" text,
	"region" text,
	"city" text,
	"device_label" text,
	"request_id" text,
	CONSTRAINT "auth_events_space_ck" CHECK ("auth_events"."space" in ('eleve', 'enseignant', 'famille', 'ecole', 'admin', 'public')),
	CONSTRAINT "auth_events_outcome_ck" CHECK ("auth_events"."outcome" in ('reussi', 'echec', 'bloque', 'info')),
	CONSTRAINT "auth_events_reason_ck" CHECK ("auth_events"."reason" in ('lien_demande', 'reussi', 'jeton_expire', 'jeton_utilise', 'code_faux', 'image_fausse', '2fa_faux', 'trop_dessais', 'domaine_refuse', 'robot', 'compte_suspendu', 'reseau_bloque')),
	CONSTRAINT "auth_events_masque_ck" CHECK ("auth_events"."email_masked" is null or "auth_events"."email_masked" like '%•%')
);
--> statement-breakpoint
CREATE TABLE "data_requests" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"kind" text NOT NULL,
	"requested_by" uuid,
	"student_id" uuid,
	"details" text,
	"status" text DEFAULT 'recue' NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"done_at" timestamp with time zone,
	"storage_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "data_requests_details_len" CHECK (char_length("data_requests"."details") between 0 and 1000),
	CONSTRAINT "data_requests_kind_ck" CHECK ("data_requests"."kind" in ('copie', 'correction', 'suppression')),
	CONSTRAINT "data_requests_status_ck" CHECK ("data_requests"."status" in ('recue', 'en_cours', 'faite', 'refusee')),
	CONSTRAINT "data_requests_delai_ck" CHECK ("data_requests"."due_at" <= "data_requests"."created_at" + interval '30 days')
);
--> statement-breakpoint
CREATE TABLE "email_domain_rules" (
	"domain" text PRIMARY KEY NOT NULL,
	"rule" text NOT NULL,
	"origin" text NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_domain_rules_rule_ck" CHECK ("email_domain_rules"."rule" in ('refuse', 'autorise')),
	CONSTRAINT "email_domain_rules_origin_ck" CHECK ("email_domain_rules"."origin" in ('automatique', 'equipe')),
	CONSTRAINT "email_domain_rules_domain_ck" CHECK ("email_domain_rules"."domain" = lower("email_domain_rules"."domain") and "email_domain_rules"."domain" !~ '[@[:space:]]')
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"job" text NOT NULL,
	"period_key" text NOT NULL,
	"status" text DEFAULT 'en_cours' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "job_runs_status_ck" CHECK ("job_runs"."status" in ('en_cours', 'fait', 'echec'))
);
--> statement-breakpoint
CREATE TABLE "metrics_daily" (
	"day" date NOT NULL,
	"metric" text NOT NULL,
	"dimension" text DEFAULT '' NOT NULL,
	"value" numeric(14, 2) NOT NULL,
	CONSTRAINT "metrics_daily_metric_dimension_day_pk" PRIMARY KEY("metric","dimension","day")
);
--> statement-breakpoint
CREATE TABLE "network_blocks" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"network_hmac" text NOT NULL,
	"network_prefix" text NOT NULL,
	"reason" text NOT NULL,
	"blocked_by" uuid,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"lifted_at" timestamp with time zone,
	CONSTRAINT "network_blocks_duree_ck" CHECK ("network_blocks"."ends_at" > "network_blocks"."starts_at" and "network_blocks"."ends_at" <= "network_blocks"."starts_at" + interval '24 hours')
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_settings_relecture_ck" CHECK ("platform_settings"."key" <> 'ia.relecture_obligatoire' or "platform_settings"."value" = 'true'::jsonb)
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"action" text NOT NULL,
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"blocked_until" timestamp with time zone,
	"strikes" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rate_limits_action_key_pk" PRIMARY KEY("action","key")
);
--> statement-breakpoint
CREATE TABLE "security_alerts" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"kind" text NOT NULL,
	"network_hmac" text,
	"network_prefix" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'ouverte' NOT NULL,
	"handled_by" uuid,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "security_alerts_kind_ck" CHECK ("security_alerts"."kind" in ('reseau_plusieurs_comptes', 'compte_echecs', 'admin_nouveau_pays', 'domaines_temporaires', 'pic_403', 'incident')),
	CONSTRAINT "security_alerts_status_ck" CHECK ("security_alerts"."status" in ('ouverte', 'ecole', 'bloquee', 'close'))
);
--> statement-breakpoint
CREATE TABLE "service_checks" (
	"service" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"status" text NOT NULL,
	"detail" text,
	"public" boolean DEFAULT true NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "service_checks_status_ck" CHECK ("service_checks"."status" in ('en_service', 'ralenti', 'en_panne'))
);
--> statement-breakpoint
CREATE TABLE "service_incidents" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"title" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trusted_networks" (
	"network_hmac" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"added_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integrations" ADD CONSTRAINT "integrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_roles" ADD CONSTRAINT "staff_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_roles" ADD CONSTRAINT "staff_roles_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_codes" ADD CONSTRAINT "class_codes_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_group_members" ADD CONSTRAINT "class_group_members_groupe_fk" FOREIGN KEY ("group_id","class_id") REFERENCES "public"."class_groups"("id","class_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_group_members" ADD CONSTRAINT "class_group_members_inscription_fk" FOREIGN KEY ("class_id","student_id") REFERENCES "public"."enrollments"("class_id","student_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_teachers" ADD CONSTRAINT "class_teachers_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_teachers" ADD CONSTRAINT "class_teachers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_version_id_consent_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."consent_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_version_id_consent_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."consent_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_request_id_consent_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."consent_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardianships" ADD CONSTRAINT "guardianships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardianships" ADD CONSTRAINT "guardianships_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_import_id_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "imports" ADD CONSTRAINT "imports_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_limits" ADD CONSTRAINT "play_limits_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_limits" ADD CONSTRAINT "play_limits_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_domains" ADD CONSTRAINT "school_domains_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_followups" ADD CONSTRAINT "school_followups_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_followups" ADD CONSTRAINT "school_followups_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_credentials" ADD CONSTRAINT "student_credentials_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_sessions" ADD CONSTRAINT "student_sessions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_settings" ADD CONSTRAINT "student_settings_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_notes" ADD CONSTRAINT "teacher_notes_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teacher_notes" ADD CONSTRAINT "teacher_notes_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_files" ADD CONSTRAINT "course_files_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_sentences" ADD CONSTRAINT "course_sentences_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_items" ADD CONSTRAINT "game_items_game_version_id_game_versions_id_fk" FOREIGN KEY ("game_version_id") REFERENCES "public"."game_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_items" ADD CONSTRAINT "game_items_sentence_id_course_sentences_id_fk" FOREIGN KEY ("sentence_id") REFERENCES "public"."course_sentences"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_template_versions" ADD CONSTRAINT "game_template_versions_template_slug_game_templates_slug_fk" FOREIGN KEY ("template_slug") REFERENCES "public"."game_templates"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_template_versions" ADD CONSTRAINT "game_template_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_template_version_id_game_template_versions_id_fk" FOREIGN KEY ("template_version_id") REFERENCES "public"."game_template_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_versions" ADD CONSTRAINT "game_versions_validated_by_users_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_template_slug_game_templates_slug_fk" FOREIGN KEY ("template_slug") REFERENCES "public"."game_templates"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_skill_slug_skills_slug_fk" FOREIGN KEY ("skill_slug") REFERENCES "public"."skills"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_shared_by_users_id_fk" FOREIGN KEY ("shared_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_library_item_id_library_items_id_fk" FOREIGN KEY ("library_item_id") REFERENCES "public"."library_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_targets" ADD CONSTRAINT "assignment_targets_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_targets" ADD CONSTRAINT "assignment_targets_defi_fk" FOREIGN KEY ("assignment_id","class_id") REFERENCES "public"."assignments"("id","class_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_group_id_class_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."class_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_events" ADD CONSTRAINT "attempt_events_attempt_id_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_events" ADD CONSTRAINT "attempt_events_game_item_id_game_items_id_fk" FOREIGN KEY ("game_item_id") REFERENCES "public"."game_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_version_fk" FOREIGN KEY ("game_version_id","game_id") REFERENCES "public"."game_versions"("id","game_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_sessions" ADD CONSTRAINT "board_sessions_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_sessions" ADD CONSTRAINT "board_sessions_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_sessions" ADD CONSTRAINT "board_sessions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "board_sessions" ADD CONSTRAINT "board_sessions_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_reads" ADD CONSTRAINT "lesson_reads_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_reads" ADD CONSTRAINT "lesson_reads_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_items" ADD CONSTRAINT "plan_items_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_time" ADD CONSTRAINT "play_time_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "play_time" ADD CONSTRAINT "play_time_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_history" ADD CONSTRAINT "skill_history_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_history" ADD CONSTRAINT "skill_history_skill_slug_skills_slug_fk" FOREIGN KEY ("skill_slug") REFERENCES "public"."skills"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_history" ADD CONSTRAINT "skill_history_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_progress" ADD CONSTRAINT "skill_progress_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_progress" ADD CONSTRAINT "skill_progress_skill_slug_skills_slug_fk" FOREIGN KEY ("skill_slug") REFERENCES "public"."skills"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_progress" ADD CONSTRAINT "skill_progress_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_insights" ADD CONSTRAINT "student_insights_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_insights" ADD CONSTRAINT "student_insights_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_defi_fk" FOREIGN KEY ("assignment_id","class_id") REFERENCES "public"."assignments"("id","class_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_equipe_fk" FOREIGN KEY ("team_id","class_id") REFERENCES "public"."teams"("id","class_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_inscription_fk" FOREIGN KEY ("class_id","student_id") REFERENCES "public"."enrollments"("class_id","student_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_messages" ADD CONSTRAINT "team_messages_phrase_slug_team_phrases_slug_fk" FOREIGN KEY ("phrase_slug") REFERENCES "public"."team_phrases"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_messages" ADD CONSTRAINT "team_messages_membre_fk" FOREIGN KEY ("team_id","student_id") REFERENCES "public"."team_members"("team_id","student_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_good_skill_skills_slug_fk" FOREIGN KEY ("good_skill") REFERENCES "public"."skills"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_hard_skill_skills_slug_fk" FOREIGN KEY ("hard_skill") REFERENCES "public"."skills"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_entry_id_tournament_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."tournament_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brick_ledger" ADD CONSTRAINT "brick_ledger_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brick_ledger" ADD CONSTRAINT "brick_ledger_attempt_id_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brick_ledger" ADD CONSTRAINT "brick_ledger_house_item_id_house_items_id_fk" FOREIGN KEY ("house_item_id") REFERENCES "public"."house_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "house_items" ADD CONSTRAINT "house_items_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "house_items" ADD CONSTRAINT "house_items_item_slug_house_catalog_slug_fk" FOREIGN KEY ("item_slug") REFERENCES "public"."house_catalog"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leagues" ADD CONSTRAINT "leagues_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_badges" ADD CONSTRAINT "student_badges_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_badges" ADD CONSTRAINT "student_badges_badge_slug_badges_slug_fk" FOREIGN KEY ("badge_slug") REFERENCES "public"."badges"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titles" ADD CONSTRAINT "titles_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titles" ADD CONSTRAINT "titles_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_log" ADD CONSTRAINT "email_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_parent_id_users_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "threads" ADD CONSTRAINT "threads_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_customers" ADD CONSTRAINT "billing_customers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing_customers" ADD CONSTRAINT "billing_customers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customer_id_billing_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."billing_customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_licence_id_licences_id_fk" FOREIGN KEY ("licence_id") REFERENCES "public"."licences"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "licences" ADD CONSTRAINT "licences_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stripe_events" ADD CONSTRAINT "stripe_events_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_customer_id_billing_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."billing_customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_template_slug_game_templates_slug_fk" FOREIGN KEY ("template_slug") REFERENCES "public"."game_templates"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_jobs" ADD CONSTRAINT "ai_jobs_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_job_id_ai_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."ai_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_counters" ADD CONSTRAINT "usage_counters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_requests" ADD CONSTRAINT "data_requests_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_domain_rules" ADD CONSTRAINT "email_domain_rules_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_blocks" ADD CONSTRAINT "network_blocks_blocked_by_users_id_fk" FOREIGN KEY ("blocked_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security_alerts" ADD CONSTRAINT "security_alerts_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trusted_networks" ADD CONSTRAINT "trusted_networks_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_provider_account_uq" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "integrations_user_id_idx" ON "integrations" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "integrations_uq" ON "integrations" USING btree ("user_id","provider");--> statement-breakpoint
CREATE INDEX "invitations_school_id_idx" ON "invitations" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "invitations_student_id_idx" ON "invitations" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "invitations_invited_by_idx" ON "invitations" USING btree ("invited_by");--> statement-breakpoint
CREATE INDEX "invitations_email_idx" ON "invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "memberships_user_id_idx" ON "memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "memberships_school_id_idx" ON "memberships" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_uq" ON "memberships" USING btree ("user_id","school_id","role");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "staff_roles_user_id_idx" ON "staff_roles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "staff_roles_granted_by_idx" ON "staff_roles" USING btree ("granted_by");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_roles_uq" ON "staff_roles" USING btree ("user_id","role");--> statement-breakpoint
CREATE INDEX "two_factor_user_id_idx" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "two_factor_secret_idx" ON "two_factor" USING btree ("secret");--> statement-breakpoint
CREATE INDEX "users_last_seen_at_idx" ON "users" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "users_erase_by_idx" ON "users" USING btree ("erase_by") WHERE "users"."erase_by" is not null;--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "verifications_expires_at_idx" ON "verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "class_codes_class_id_idx" ON "class_codes" USING btree ("class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "class_codes_actif_uq" ON "class_codes" USING btree ("class_id") WHERE "class_codes"."revoked_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "class_group_members_uq" ON "class_group_members" USING btree ("group_id","student_id");--> statement-breakpoint
CREATE INDEX "class_group_members_groupe_idx" ON "class_group_members" USING btree ("group_id","class_id");--> statement-breakpoint
CREATE INDEX "class_group_members_inscription_idx" ON "class_group_members" USING btree ("class_id","student_id");--> statement-breakpoint
CREATE INDEX "class_groups_class_id_idx" ON "class_groups" USING btree ("class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "class_groups_nom_uq" ON "class_groups" USING btree ("class_id","name");--> statement-breakpoint
CREATE INDEX "class_teachers_class_id_idx" ON "class_teachers" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "class_teachers_user_id_idx" ON "class_teachers" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "class_teachers_uq" ON "class_teachers" USING btree ("class_id","user_id");--> statement-breakpoint
CREATE INDEX "classes_school_id_idx" ON "classes" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "classes_created_by_idx" ON "classes" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "consent_requests_student_id_idx" ON "consent_requests" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "consent_requests_class_id_idx" ON "consent_requests" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "consent_requests_version_id_idx" ON "consent_requests" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "consent_requests_requested_by_idx" ON "consent_requests" USING btree ("requested_by");--> statement-breakpoint
CREATE UNIQUE INDEX "consent_requests_ouverte_uq" ON "consent_requests" USING btree ("student_id") WHERE "consent_requests"."status" = 'envoyee';--> statement-breakpoint
CREATE INDEX "consent_requests_statut_idx" ON "consent_requests" USING btree ("status","sent_at");--> statement-breakpoint
CREATE INDEX "consents_version_id_idx" ON "consents" USING btree ("version_id");--> statement-breakpoint
CREATE INDEX "consents_request_id_idx" ON "consents" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "consents_dernier_idx" ON "consents" USING btree ("student_id","scope","signed_at");--> statement-breakpoint
CREATE INDEX "enrollments_class_id_idx" ON "enrollments" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "enrollments_student_id_idx" ON "enrollments" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "guardianships_user_id_idx" ON "guardianships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "guardianships_student_id_idx" ON "guardianships" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "guardianships_uq" ON "guardianships" USING btree ("user_id","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "guardianships_principal_uq" ON "guardianships" USING btree ("student_id") WHERE "guardianships"."is_primary";--> statement-breakpoint
CREATE INDEX "import_rows_import_id_idx" ON "import_rows" USING btree ("import_id");--> statement-breakpoint
CREATE UNIQUE INDEX "import_rows_uq" ON "import_rows" USING btree ("import_id","line_number");--> statement-breakpoint
CREATE INDEX "imports_school_id_idx" ON "imports" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "imports_created_by_idx" ON "imports" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "imports_erase_at_idx" ON "imports" USING btree ("erase_at");--> statement-breakpoint
CREATE INDEX "play_limits_updated_by_idx" ON "play_limits" USING btree ("updated_by");--> statement-breakpoint
CREATE INDEX "school_domains_school_id_idx" ON "school_domains" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "school_followups_school_id_idx" ON "school_followups" USING btree ("school_id","happened_on");--> statement-breakpoint
CREATE INDEX "school_followups_created_by_idx" ON "school_followups" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "student_sessions_student_id_idx" ON "student_sessions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_sessions_expires_at_idx" ON "student_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "students_school_id_idx" ON "students" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "students_created_by_idx" ON "students" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "students_last_active_at_idx" ON "students" USING btree ("last_active_at");--> statement-breakpoint
CREATE INDEX "students_erase_by_idx" ON "students" USING btree ("erase_by") WHERE "students"."erase_by" is not null;--> statement-breakpoint
CREATE INDEX "teacher_notes_author_id_idx" ON "teacher_notes" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "teacher_notes_student_id_idx" ON "teacher_notes" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teacher_notes_uq" ON "teacher_notes" USING btree ("author_id","student_id");--> statement-breakpoint
CREATE INDEX "course_files_course_id_idx" ON "course_files" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "course_sentences_course_id_idx" ON "course_sentences" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_sentences_uq" ON "course_sentences" USING btree ("course_id","position");--> statement-breakpoint
CREATE INDEX "courses_owner_id_idx" ON "courses" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "exports_game_id_idx" ON "exports" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "exports_user_idx" ON "exports" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "game_items_game_version_id_idx" ON "game_items" USING btree ("game_version_id");--> statement-breakpoint
CREATE INDEX "game_items_sentence_id_idx" ON "game_items" USING btree ("sentence_id");--> statement-breakpoint
CREATE UNIQUE INDEX "game_items_uq" ON "game_items" USING btree ("game_version_id","position");--> statement-breakpoint
CREATE INDEX "game_template_versions_template_slug_idx" ON "game_template_versions" USING btree ("template_slug");--> statement-breakpoint
CREATE INDEX "game_template_versions_created_by_idx" ON "game_template_versions" USING btree ("created_by");--> statement-breakpoint
CREATE UNIQUE INDEX "game_template_versions_uq" ON "game_template_versions" USING btree ("template_slug","version");--> statement-breakpoint
CREATE UNIQUE INDEX "game_template_versions_en_service_uq" ON "game_template_versions" USING btree ("template_slug") WHERE "game_template_versions"."status" = 'en_service';--> statement-breakpoint
CREATE INDEX "game_versions_game_id_idx" ON "game_versions" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "game_versions_template_version_id_idx" ON "game_versions" USING btree ("template_version_id");--> statement-breakpoint
CREATE INDEX "game_versions_validated_by_idx" ON "game_versions" USING btree ("validated_by");--> statement-breakpoint
CREATE UNIQUE INDEX "game_versions_uq" ON "game_versions" USING btree ("game_id","version");--> statement-breakpoint
CREATE INDEX "games_owner_id_idx" ON "games" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "games_template_slug_idx" ON "games" USING btree ("template_slug");--> statement-breakpoint
CREATE INDEX "games_course_id_idx" ON "games" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "games_skill_slug_idx" ON "games" USING btree ("skill_slug");--> statement-breakpoint
CREATE INDEX "lessons_owner_id_idx" ON "lessons" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "lessons_class_id_idx" ON "lessons" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "lessons_course_id_idx" ON "lessons" USING btree ("course_id");--> statement-breakpoint
CREATE UNIQUE INDEX "library_items_game_uq" ON "library_items" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "library_items_shared_by_idx" ON "library_items" USING btree ("shared_by");--> statement-breakpoint
CREATE INDEX "library_items_statut_idx" ON "library_items" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "reviews_library_item_id_idx" ON "reviews" USING btree ("library_item_id");--> statement-breakpoint
CREATE INDEX "reviews_reviewer_id_idx" ON "reviews" USING btree ("reviewer_id");--> statement-breakpoint
CREATE INDEX "assignment_targets_defi_idx" ON "assignment_targets" USING btree ("assignment_id","class_id");--> statement-breakpoint
CREATE INDEX "assignment_targets_student_id_idx" ON "assignment_targets" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "assignment_targets_class_id_idx" ON "assignment_targets" USING btree ("class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "assignment_targets_uq" ON "assignment_targets" USING btree ("assignment_id","student_id");--> statement-breakpoint
CREATE INDEX "assignments_created_by_idx" ON "assignments" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "assignments_game_id_idx" ON "assignments" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "assignments_lesson_id_idx" ON "assignments" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "assignments_group_id_idx" ON "assignments" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "assignments_class_id_idx" ON "assignments" USING btree ("class_id","status","due_at");--> statement-breakpoint
CREATE INDEX "attempt_events_game_item_id_idx" ON "attempt_events" USING btree ("game_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "attempt_events_uq" ON "attempt_events" USING btree ("attempt_id","seq");--> statement-breakpoint
CREATE INDEX "attempts_eleve_idx" ON "attempts" USING btree ("student_id","started_at");--> statement-breakpoint
CREATE INDEX "attempts_class_id_idx" ON "attempts" USING btree ("class_id","started_at") WHERE "attempts"."class_id" is not null;--> statement-breakpoint
CREATE INDEX "attempts_assignment_id_idx" ON "attempts" USING btree ("assignment_id","student_id") WHERE "attempts"."assignment_id" is not null;--> statement-breakpoint
CREATE INDEX "attempts_tournoi_idx" ON "attempts" USING btree ("tournament_id","student_id","finished_at") WHERE "attempts"."tournament_id" is not null;--> statement-breakpoint
CREATE INDEX "attempts_team_id_idx" ON "attempts" USING btree ("team_id") WHERE "attempts"."team_id" is not null;--> statement-breakpoint
CREATE INDEX "attempts_a_verifier_idx" ON "attempts" USING btree ("created_at") WHERE "attempts"."check_status" = 'a_verifier';--> statement-breakpoint
CREATE INDEX "attempts_version_idx" ON "attempts" USING btree ("game_version_id","game_id");--> statement-breakpoint
CREATE INDEX "attempts_game_id_idx" ON "attempts" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "board_sessions_class_id_idx" ON "board_sessions" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "board_sessions_host_id_idx" ON "board_sessions" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "board_sessions_game_id_idx" ON "board_sessions" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "board_sessions_assignment_id_idx" ON "board_sessions" USING btree ("assignment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_submission_uq" ON "feedback" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "feedback_author_id_idx" ON "feedback" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "lesson_reads_lesson_id_idx" ON "lesson_reads" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "lesson_reads_student_id_idx" ON "lesson_reads" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_reads_uq" ON "lesson_reads" USING btree ("lesson_id","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_items_uq" ON "plan_items" USING btree ("class_id","day","position");--> statement-breakpoint
CREATE INDEX "plan_items_lesson_id_idx" ON "plan_items" USING btree ("lesson_id");--> statement-breakpoint
CREATE INDEX "plan_items_assignment_id_idx" ON "plan_items" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "play_time_class_id_idx" ON "play_time" USING btree ("class_id","day");--> statement-breakpoint
CREATE INDEX "skill_history_class_id_idx" ON "skill_history" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "skill_history_skill_slug_idx" ON "skill_history" USING btree ("skill_slug");--> statement-breakpoint
CREATE INDEX "skill_progress_class_id_idx" ON "skill_progress" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "skill_progress_skill_slug_idx" ON "skill_progress" USING btree ("skill_slug");--> statement-breakpoint
CREATE INDEX "student_insights_class_id_idx" ON "student_insights" USING btree ("class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_insights_uq" ON "student_insights" USING btree ("student_id","class_id");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_uq" ON "submissions" USING btree ("assignment_id","student_id","version");--> statement-breakpoint
CREATE INDEX "submissions_defi_idx" ON "submissions" USING btree ("assignment_id","class_id");--> statement-breakpoint
CREATE INDEX "submissions_classe_idx" ON "submissions" USING btree ("class_id","status","submitted_at");--> statement-breakpoint
CREATE INDEX "submissions_student_id_idx" ON "submissions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "team_members_equipe_idx" ON "team_members" USING btree ("team_id","class_id");--> statement-breakpoint
CREATE INDEX "team_members_inscription_idx" ON "team_members" USING btree ("class_id","student_id");--> statement-breakpoint
CREATE INDEX "team_members_student_id_idx" ON "team_members" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "team_messages_phrase_slug_idx" ON "team_messages" USING btree ("phrase_slug");--> statement-breakpoint
CREATE INDEX "team_messages_equipe_idx" ON "team_messages" USING btree ("team_id","student_id");--> statement-breakpoint
CREATE INDEX "teams_class_id_idx" ON "teams" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "teams_game_id_idx" ON "teams" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "teams_assignment_id_idx" ON "teams" USING btree ("assignment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_reports_uq" ON "weekly_reports" USING btree ("student_id","week_start");--> statement-breakpoint
CREATE INDEX "weekly_reports_good_skill_idx" ON "weekly_reports" USING btree ("good_skill");--> statement-breakpoint
CREATE INDEX "weekly_reports_hard_skill_idx" ON "weekly_reports" USING btree ("hard_skill");--> statement-breakpoint
CREATE INDEX "appeals_entry_id_idx" ON "appeals" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "appeals_opened_by_idx" ON "appeals" USING btree ("opened_by");--> statement-breakpoint
CREATE INDEX "appeals_decided_by_idx" ON "appeals" USING btree ("decided_by");--> statement-breakpoint
CREATE INDEX "brick_ledger_student_id_idx" ON "brick_ledger" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "brick_ledger_attempt_uq" ON "brick_ledger" USING btree ("attempt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "brick_ledger_house_item_uq" ON "brick_ledger" USING btree ("house_item_id");--> statement-breakpoint
CREATE INDEX "house_items_student_id_idx" ON "house_items" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "house_items_item_slug_idx" ON "house_items" USING btree ("item_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "house_items_uq" ON "house_items" USING btree ("student_id","item_slug");--> statement-breakpoint
CREATE INDEX "leagues_tournament_id_idx" ON "leagues" USING btree ("tournament_id");--> statement-breakpoint
CREATE UNIQUE INDEX "leagues_uq" ON "leagues" USING btree ("tournament_id","grade");--> statement-breakpoint
CREATE INDEX "student_badges_student_id_idx" ON "student_badges" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_badges_badge_slug_idx" ON "student_badges" USING btree ("badge_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "student_badges_uq" ON "student_badges" USING btree ("student_id","badge_slug");--> statement-breakpoint
CREATE INDEX "titles_student_id_idx" ON "titles" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "titles_tournament_id_idx" ON "titles" USING btree ("tournament_id");--> statement-breakpoint
CREATE UNIQUE INDEX "titles_uq" ON "titles" USING btree ("student_id","label","period");--> statement-breakpoint
CREATE INDEX "tournament_entries_league_id_idx" ON "tournament_entries" USING btree ("league_id");--> statement-breakpoint
CREATE INDEX "tournament_entries_student_id_idx" ON "tournament_entries" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tournament_entries_uq" ON "tournament_entries" USING btree ("league_id","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tournament_entries_pseudo_uq" ON "tournament_entries" USING btree ("league_id","pseudo");--> statement-breakpoint
CREATE INDEX "tournaments_game_id_idx" ON "tournaments" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "tournaments_class_id_idx" ON "tournaments" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "tournaments_created_by_idx" ON "tournaments" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "tournaments_statut_idx" ON "tournaments" USING btree ("status","ends_at");--> statement-breakpoint
CREATE INDEX "announcements_created_by_idx" ON "announcements" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "announcements_periode_idx" ON "announcements" USING btree ("status","starts_at","ends_at");--> statement-breakpoint
CREATE INDEX "email_log_user_id_idx" ON "email_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "email_log_statut_idx" ON "email_log" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "help_votes_article_idx" ON "help_votes" USING btree ("article");--> statement-breakpoint
CREATE INDEX "messages_sender_id_idx" ON "messages" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "messages_thread_id_idx" ON "messages" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_id_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_student_id_idx" ON "notifications" USING btree ("student_id","created_at");--> statement-breakpoint
CREATE INDEX "reports_reported_by_idx" ON "reports" USING btree ("reported_by");--> statement-breakpoint
CREATE INDEX "reports_handled_by_idx" ON "reports" USING btree ("handled_by");--> statement-breakpoint
CREATE INDEX "reports_cible_idx" ON "reports" USING btree ("target_kind","target_id");--> statement-breakpoint
CREATE INDEX "support_messages_author_id_idx" ON "support_messages" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "support_messages_ticket_id_idx" ON "support_messages" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "support_tickets_user_id_idx" ON "support_tickets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "support_tickets_assigned_to_idx" ON "support_tickets" USING btree ("assigned_to");--> statement-breakpoint
CREATE INDEX "support_tickets_statut_idx" ON "support_tickets" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "threads_class_id_idx" ON "threads" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "threads_student_id_idx" ON "threads" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "threads_teacher_id_idx" ON "threads" USING btree ("teacher_id","last_message_at");--> statement-breakpoint
CREATE INDEX "threads_parent_id_idx" ON "threads" USING btree ("parent_id","last_message_at");--> statement-breakpoint
CREATE UNIQUE INDEX "threads_prive_uq" ON "threads" USING btree ("class_id","teacher_id","parent_id","student_id") WHERE "threads"."kind" = 'prive';--> statement-breakpoint
CREATE UNIQUE INDEX "threads_classe_uq" ON "threads" USING btree ("class_id","teacher_id") WHERE "threads"."kind" = 'classe';--> statement-breakpoint
CREATE INDEX "invoices_subscription_id_idx" ON "invoices" USING btree ("subscription_id");--> statement-breakpoint
CREATE INDEX "invoices_licence_id_idx" ON "invoices" USING btree ("licence_id");--> statement-breakpoint
CREATE INDEX "invoices_customer_id_idx" ON "invoices" USING btree ("customer_id","issued_at");--> statement-breakpoint
CREATE INDEX "invoices_statut_idx" ON "invoices" USING btree ("status","issued_at");--> statement-breakpoint
CREATE INDEX "invoices_issued_at_idx" ON "invoices" USING btree ("issued_at");--> statement-breakpoint
CREATE INDEX "licences_school_id_idx" ON "licences" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "licences_ends_on_idx" ON "licences" USING btree ("ends_on");--> statement-breakpoint
CREATE UNIQUE INDEX "licences_debut_uq" ON "licences" USING btree ("school_id","starts_on") WHERE "licences"."status" <> 'annulee';--> statement-breakpoint
CREATE INDEX "quotes_school_id_idx" ON "quotes" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "quotes_statut_idx" ON "quotes" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "refunds_requested_by_idx" ON "refunds" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "refunds_handled_by_idx" ON "refunds" USING btree ("handled_by");--> statement-breakpoint
CREATE INDEX "refunds_invoice_id_idx" ON "refunds" USING btree ("invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "refunds_ouvert_uq" ON "refunds" USING btree ("invoice_id") WHERE "refunds"."status" = 'demande';--> statement-breakpoint
CREATE INDEX "refunds_statut_idx" ON "refunds" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "stripe_events_invoice_id_idx" ON "stripe_events" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "stripe_events_statut_idx" ON "stripe_events" USING btree ("status","received_at");--> statement-breakpoint
CREATE INDEX "subscriptions_customer_id_idx" ON "subscriptions" USING btree ("customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_vivant_uq" ON "subscriptions" USING btree ("customer_id","plan") WHERE "subscriptions"."status" in ('actif', 'echec');--> statement-breakpoint
CREATE INDEX "subscriptions_statut_idx" ON "subscriptions" USING btree ("status","current_period_end");--> statement-breakpoint
CREATE INDEX "ai_jobs_course_id_idx" ON "ai_jobs" USING btree ("course_id");--> statement-breakpoint
CREATE INDEX "ai_jobs_template_slug_idx" ON "ai_jobs" USING btree ("template_slug");--> statement-breakpoint
CREATE INDEX "ai_jobs_game_id_idx" ON "ai_jobs" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "ai_jobs_submission_id_idx" ON "ai_jobs" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX "ai_jobs_user_id_idx" ON "ai_jobs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_jobs_file_idx" ON "ai_jobs" USING btree ("created_at") WHERE "ai_jobs"."status" in ('attente', 'en_cours');--> statement-breakpoint
CREATE UNIQUE INDEX "ai_jobs_proposition_uq" ON "ai_jobs" USING btree ("course_id","template_slug") WHERE "ai_jobs"."kind" = 'proposition' and "ai_jobs"."status" not in ('echec', 'abandonne');--> statement-breakpoint
CREATE INDEX "ai_usage_job_id_idx" ON "ai_usage" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "ai_usage_created_at_idx" ON "ai_usage" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "usage_counters_user_id_idx" ON "usage_counters" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "usage_counters_uq" ON "usage_counters" USING btree ("user_id","counter","period_start");--> statement-breakpoint
CREATE INDEX "audit_log_created_at_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_log_actor_id_idx" ON "audit_log" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_cible_idx" ON "audit_log" USING btree ("target_kind","target_id","created_at");--> statement-breakpoint
CREATE INDEX "auth_events_created_at_idx" ON "auth_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "auth_events_user_id_idx" ON "auth_events" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "auth_events_reseau_idx" ON "auth_events" USING btree ("network_hmac","created_at");--> statement-breakpoint
CREATE INDEX "auth_events_courriel_idx" ON "auth_events" USING btree ("email_hmac","created_at");--> statement-breakpoint
CREATE INDEX "auth_events_domaine_idx" ON "auth_events" USING btree ("email_domain","created_at") WHERE "auth_events"."email_domain" is not null;--> statement-breakpoint
CREATE INDEX "data_requests_requested_by_idx" ON "data_requests" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "data_requests_student_id_idx" ON "data_requests" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "data_requests_statut_idx" ON "data_requests" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "email_domain_rules_added_by_idx" ON "email_domain_rules" USING btree ("added_by");--> statement-breakpoint
CREATE UNIQUE INDEX "job_runs_uq" ON "job_runs" USING btree ("job","period_key");--> statement-breakpoint
CREATE INDEX "network_blocks_blocked_by_idx" ON "network_blocks" USING btree ("blocked_by");--> statement-breakpoint
CREATE INDEX "network_blocks_reseau_idx" ON "network_blocks" USING btree ("network_hmac","ends_at");--> statement-breakpoint
CREATE INDEX "platform_settings_updated_by_idx" ON "platform_settings" USING btree ("updated_by");--> statement-breakpoint
CREATE INDEX "rate_limits_updated_at_idx" ON "rate_limits" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "security_alerts_handled_by_idx" ON "security_alerts" USING btree ("handled_by");--> statement-breakpoint
CREATE INDEX "security_alerts_statut_idx" ON "security_alerts" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "service_incidents_started_at_idx" ON "service_incidents" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "trusted_networks_added_by_idx" ON "trusted_networks" USING btree ("added_by");