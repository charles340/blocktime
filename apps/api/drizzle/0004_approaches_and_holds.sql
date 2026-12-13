ALTER TABLE "flights" ADD COLUMN "approaches" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "flights" ADD COLUMN "holds" integer DEFAULT 0 NOT NULL;