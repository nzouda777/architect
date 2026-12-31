CREATE TABLE "offered_plans" (
	"id" uuid PRIMARY KEY DEFAULT app.uuid_v7() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text NOT NULL,
	"offered_by" uuid,
	"withdrawn_at" timestamp with time zone,
	"withdrawn_by" uuid,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "offered_plans_plan_ck" CHECK ("offered_plans"."plan" in ('pro', 'famille')),
	CONSTRAINT "offered_plans_dates_ck" CHECK ("offered_plans"."starts_on" <= "offered_plans"."ends_on" and "offered_plans"."ends_on" <= "offered_plans"."starts_on" + 1100),
	CONSTRAINT "offered_plans_reason_len" CHECK (char_length("offered_plans"."reason") between 1 and 300),
	CONSTRAINT "offered_plans_retrait_ck" CHECK ("offered_plans"."withdrawn_at" is null or "offered_plans"."closed_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "offered_plans" ADD CONSTRAINT "offered_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offered_plans" ADD CONSTRAINT "offered_plans_offered_by_users_id_fk" FOREIGN KEY ("offered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offered_plans" ADD CONSTRAINT "offered_plans_withdrawn_by_users_id_fk" FOREIGN KEY ("withdrawn_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "offered_plans_vivant_uq" ON "offered_plans" USING btree ("user_id","plan") WHERE "offered_plans"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "offered_plans_offered_by_idx" ON "offered_plans" USING btree ("offered_by");--> statement-breakpoint
CREATE INDEX "offered_plans_withdrawn_by_idx" ON "offered_plans" USING btree ("withdrawn_by");--> statement-breakpoint
CREATE INDEX "offered_plans_compte_idx" ON "offered_plans" USING btree ("user_id","created_at");--> statement-breakpoint

-- Abonnements offerts par l'administration. Compatible avec la version en ligne : une table neuve, que rien d'autre ne lit.
-- `closed_at` libère la place : au retrait, ou quand un cadeau fini laisse la place au suivant. L'index unique garantit un seul cadeau vivant.
ALTER TABLE offered_plans ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE offered_plans FORCE ROW LEVEL SECURITY;--> statement-breakpoint
-- Une offre donnée ne se modifie pas : ni compte, ni dates, ni motif. On la retire, et on en donne une autre.
GRANT SELECT, INSERT, UPDATE (withdrawn_at, withdrawn_by, closed_at) ON offered_plans TO architect_app;--> statement-breakpoint
CREATE POLICY soi_lit ON offered_plans FOR SELECT TO architect_app USING (user_id = (SELECT app.utilisateur()));--> statement-breakpoint
-- Les mêmes rôles que la fiche d'un compte. Le support lit pour répondre à la personne, il n'écrit pas.
CREATE POLICY equipe_lit ON offered_plans FOR SELECT TO architect_app USING ((SELECT app.equipe('administration', 'support')));--> statement-breakpoint
-- Les tâches lisent les droits d'un compte. Aucune n'offre ni ne retire.
CREATE POLICY systeme_lit ON offered_plans FOR SELECT TO architect_app USING ((SELECT app.systeme()));--> statement-breakpoint
-- L'équipe ne s'en offre pas : ni à soi-même, ni à un collègue.
CREATE POLICY administration_ajoute ON offered_plans FOR INSERT TO architect_app WITH CHECK (
  (SELECT app.equipe('administration')) AND offered_by = (SELECT app.utilisateur()) AND user_id <> (SELECT app.utilisateur())
  AND NOT EXISTS (SELECT 1 FROM staff_roles s WHERE s.user_id = offered_plans.user_id AND s.revoked_at IS NULL)
  AND withdrawn_at IS NULL AND withdrawn_by IS NULL AND closed_at IS NULL);--> statement-breakpoint
-- Une place se libère par un retrait signé, ou parce que le cadeau est fini. Un cadeau retiré ne revient pas.
CREATE POLICY administration_retire ON offered_plans FOR UPDATE TO architect_app
  USING ((SELECT app.equipe('administration')) AND closed_at IS NULL)
  WITH CHECK ((SELECT app.equipe('administration')) AND closed_at IS NOT NULL
    AND ((withdrawn_at IS NOT NULL AND withdrawn_by = (SELECT app.utilisateur()))
      OR (withdrawn_at IS NULL AND withdrawn_by IS NULL AND ends_on < (now() AT TIME ZONE 'America/Toronto')::date)));
