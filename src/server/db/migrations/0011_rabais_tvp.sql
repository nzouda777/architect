ALTER TABLE "invoices" ADD COLUMN "discount_cents" integer;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "pst_cents" integer GENERATED ALWAYS AS (case when province = 'QC' then 0 else qst_cents end) STORED;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_rabais_ck" CHECK ("invoices"."discount_cents" between 0 and "invoices"."credit_cents");