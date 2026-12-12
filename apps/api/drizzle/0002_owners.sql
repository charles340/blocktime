CREATE TABLE "users" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"provider" text NOT NULL,
	"provider_account_id" text NOT NULL,
	"name" text NOT NULL,
	"avatar_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_provider_account" UNIQUE("provider","provider_account_id")
);
--> statement-breakpoint
ALTER TABLE "aircraft" DROP CONSTRAINT "aircraft_registration_unique";--> statement-breakpoint
DROP INDEX "flights_off_block_idx";--> statement-breakpoint
-- Rows from before accounts existed go to the built-in local user. The
-- generated statements added the columns as NOT NULL in one step, which
-- fails on a table that already has rows.
INSERT INTO "users" ("provider", "provider_account_id", "name")
SELECT 'local', 'local', 'Local pilot' WHERE EXISTS (SELECT 1 FROM "aircraft");--> statement-breakpoint
ALTER TABLE "aircraft" ADD COLUMN "owner_id" integer;--> statement-breakpoint
ALTER TABLE "flights" ADD COLUMN "owner_id" integer;--> statement-breakpoint
UPDATE "aircraft" SET "owner_id" = (SELECT "id" FROM "users" WHERE "provider" = 'local');--> statement-breakpoint
UPDATE "flights" SET "owner_id" = (SELECT "id" FROM "users" WHERE "provider" = 'local');--> statement-breakpoint
ALTER TABLE "aircraft" ALTER COLUMN "owner_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "flights" ALTER COLUMN "owner_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "aircraft" ADD CONSTRAINT "aircraft_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flights" ADD CONSTRAINT "flights_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flights_owner_off_block_idx" ON "flights" USING btree ("owner_id","off_block");--> statement-breakpoint
ALTER TABLE "aircraft" ADD CONSTRAINT "aircraft_owner_registration" UNIQUE("owner_id","registration");