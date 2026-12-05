CREATE TYPE "public"."aircraft_class" AS ENUM('sep', 'mep', 'set', 'tmg');--> statement-breakpoint
CREATE TYPE "public"."pilot_function" AS ENUM('pic', 'copilot', 'dual', 'instructor');--> statement-breakpoint
CREATE TABLE "aircraft" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "aircraft_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"registration" text NOT NULL,
	"type" text NOT NULL,
	"class" "aircraft_class" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aircraft_registration_unique" UNIQUE("registration")
);
--> statement-breakpoint
CREATE TABLE "flights" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "flights_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"aircraft_id" integer NOT NULL,
	"departure" text NOT NULL,
	"arrival" text NOT NULL,
	"off_block" timestamp with time zone NOT NULL,
	"on_block" timestamp with time zone NOT NULL,
	"total_minutes" integer NOT NULL,
	"pilot_function" "pilot_function" NOT NULL,
	"pic_name" text NOT NULL,
	"night_minutes" integer DEFAULT 0 NOT NULL,
	"ifr_minutes" integer DEFAULT 0 NOT NULL,
	"landings_day" integer DEFAULT 0 NOT NULL,
	"landings_night" integer DEFAULT 0 NOT NULL,
	"remarks" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "flights_block_order" CHECK ("flights"."on_block" > "flights"."off_block"),
	CONSTRAINT "flights_time_within_total" CHECK ("flights"."night_minutes" <= "flights"."total_minutes" and "flights"."ifr_minutes" <= "flights"."total_minutes")
);
--> statement-breakpoint
ALTER TABLE "flights" ADD CONSTRAINT "flights_aircraft_id_aircraft_id_fk" FOREIGN KEY ("aircraft_id") REFERENCES "public"."aircraft"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "flights_off_block_idx" ON "flights" USING btree ("off_block");