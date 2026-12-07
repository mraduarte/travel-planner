CREATE TYPE "activity_status" AS ENUM('WANT_TO_VISIT', 'NEEDS_PLANNING', 'PLANNED', 'BOOKED', 'VISITED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"place_id" uuid,
	"city_id" uuid,
	"category_id" uuid,
	"day_index" smallint,
	"position" varchar(64) NOT NULL,
	"name" varchar(200) NOT NULL,
	"address" varchar(400),
	"lat" double precision,
	"lng" double precision,
	"start_time" char(5),
	"end_time" char(5),
	"duration_minutes" integer,
	"price" numeric(12,2),
	"currency" char(3),
	"price_source" "price_source",
	"official_url" text,
	"photo_url" text,
	"requires_booking" boolean DEFAULT false NOT NULL,
	"status" "activity_status" DEFAULT 'PLANNED'::"activity_status" NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "activities_trip_day_idx" ON "activities" ("trip_id","day_index");--> statement-breakpoint
CREATE INDEX "activities_place_idx" ON "activities" ("place_id");--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_place_id_places_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_city_id_trip_cities_id_fkey" FOREIGN KEY ("city_id") REFERENCES "trip_cities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_category_id_place_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "place_categories"("id") ON DELETE SET NULL;