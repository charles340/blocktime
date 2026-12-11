ALTER TABLE "flights" DROP CONSTRAINT "flights_time_within_total";--> statement-breakpoint
ALTER TABLE "flights" ADD COLUMN "instrument_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "flights" ADD COLUMN "cross_country_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "flights" ADD CONSTRAINT "flights_time_within_total" CHECK (greatest("flights"."night_minutes", "flights"."ifr_minutes", "flights"."instrument_minutes", "flights"."cross_country_minutes") <= "flights"."total_minutes");