ALTER TABLE "exports" ADD COLUMN "assignment_id" uuid;--> statement-breakpoint
ALTER TABLE "exports" ADD COLUMN "student_id" uuid;--> statement-breakpoint
ALTER TABLE "exports" ADD COLUMN "lesson_id" uuid;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exports_assignment_id_idx" ON "exports" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "exports_student_id_idx" ON "exports" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "exports_lesson_id_idx" ON "exports" USING btree ("lesson_id");--> statement-breakpoint
-- Un export garde ses règles d'auteur, et montre un élève seulement à qui le suit encore. Ses résultats et son bilan demandent aussi l'accord de partage :
-- si le parent le retire, ou si l'élève quitte la classe, l'enseignant ne retrouve plus le fichier.
DROP POLICY soi ON exports;--> statement-breakpoint
CREATE POLICY soi ON exports TO architect_app USING (user_id = (SELECT app.adulte_actif()) AND (student_id IS NULL
  OR student_id = ANY ((SELECT app.mes_enfants())::uuid[])
  OR student_id = ANY (CASE WHEN kind IN ('bilan', 'resultats') THEN (SELECT app.mes_eleves_partage())::uuid[] ELSE (SELECT app.mes_eleves())::uuid[] END)));--> statement-breakpoint
-- À la création, la personne doit pouvoir lire ce qu'elle exporte, avec ses propres droits. Un défi : seulement celui d'une de ses classes.
CREATE POLICY objets ON exports AS RESTRICTIVE FOR INSERT TO architect_app WITH CHECK (app.systeme() OR (
  (game_id IS NULL OR EXISTS (SELECT 1 FROM games g WHERE g.id = game_id))
  AND (lesson_id IS NULL OR EXISTS (SELECT 1 FROM lessons l WHERE l.id = lesson_id))
  AND (assignment_id IS NULL OR EXISTS (SELECT 1 FROM assignments a WHERE a.id = assignment_id AND a.class_id = ANY ((SELECT app.mes_classes())::uuid[])))));--> statement-breakpoint
-- Un export ne change jamais d'objet ni de personne.
REVOKE UPDATE ON exports FROM architect_app;--> statement-breakpoint
GRANT UPDATE (status, options, file_name, pages, storage_key, expires_at) ON exports TO architect_app;
