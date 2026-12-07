CREATE TYPE "leg_kind" AS ENUM('AUTO', 'START', 'END');--> statement-breakpoint
CREATE TYPE "price_unit" AS ENUM('PER_PERSON', 'TOTAL');--> statement-breakpoint
CREATE TYPE "transport_mode" AS ENUM('TRAIN', 'BUS', 'FLIGHT', 'CAR', 'FERRY', 'OTHER');--> statement-breakpoint
CREATE TABLE "transport_legs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"kind" "leg_kind" NOT NULL,
	"from_city_id" uuid,
	"to_city_id" uuid,
	"from_name" varchar(120) NOT NULL,
	"to_name" varchar(120) NOT NULL,
	"date" date,
	"selected_option_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transport_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"leg_id" uuid NOT NULL,
	"mode" "transport_mode" NOT NULL,
	"company" varchar(120),
	"departure_time" char(5),
	"arrival_time" char(5),
	"duration_minutes" integer,
	"price" numeric(12,2),
	"currency" char(3),
	"price_source" "price_source" DEFAULT 'MANUAL'::"price_source" NOT NULL,
	"price_unit" "price_unit" DEFAULT 'PER_PERSON'::"price_unit" NOT NULL,
	"booking_url" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "transport_option_id" uuid;--> statement-breakpoint
CREATE INDEX "transport_legs_trip_idx" ON "transport_legs" ("trip_id");--> statement-breakpoint
CREATE UNIQUE INDEX "transport_legs_auto_pair_idx" ON "transport_legs" ("trip_id","from_city_id","to_city_id") WHERE "kind" = 'AUTO';--> statement-breakpoint
CREATE INDEX "transport_options_leg_idx" ON "transport_options" ("leg_id");--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_transport_option_id_transport_options_id_fkey" FOREIGN KEY ("transport_option_id") REFERENCES "transport_options"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "transport_legs" ADD CONSTRAINT "transport_legs_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "transport_legs" ADD CONSTRAINT "transport_legs_from_city_id_trip_cities_id_fkey" FOREIGN KEY ("from_city_id") REFERENCES "trip_cities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "transport_legs" ADD CONSTRAINT "transport_legs_to_city_id_trip_cities_id_fkey" FOREIGN KEY ("to_city_id") REFERENCES "trip_cities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "transport_options" ADD CONSTRAINT "transport_options_leg_id_transport_legs_id_fkey" FOREIGN KEY ("leg_id") REFERENCES "transport_legs"("id") ON DELETE CASCADE;