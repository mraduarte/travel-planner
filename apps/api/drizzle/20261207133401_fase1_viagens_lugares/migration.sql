CREATE TYPE "price_source" AS ENUM('API_QUOTE', 'ESTIMATE', 'MANUAL', 'CONFIRMED');--> statement-breakpoint
CREATE TYPE "travel_style" AS ENUM('ECONOMIC', 'INTERMEDIATE', 'COMFORT');--> statement-breakpoint
CREATE TYPE "trip_status" AS ENUM('PLANNING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED');--> statement-breakpoint
CREATE TABLE "place_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"slug" varchar(40),
	"name" varchar(60) NOT NULL,
	"color" char(7) NOT NULL,
	"icon" varchar(40) DEFAULT 'map-pin' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_categories_user_slug_uq" UNIQUE("user_id","slug")
);
--> statement-breakpoint
CREATE TABLE "place_list_items" (
	"list_id" uuid,
	"place_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_list_items_pkey" PRIMARY KEY("list_id","place_id")
);
--> statement-breakpoint
CREATE TABLE "place_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"color" char(7) DEFAULT '#1D5A57' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"city_id" uuid,
	"category_id" uuid NOT NULL,
	"name" varchar(200) NOT NULL,
	"description" text,
	"address" varchar(400),
	"lat" double precision,
	"lng" double precision,
	"provider_ref" varchar(120),
	"website" text,
	"booking_url" text,
	"photo_url" text,
	"opening_hours" varchar(400),
	"rating" numeric(2,1),
	"price_level" smallint,
	"entry_price" numeric(12,2),
	"entry_currency" char(3),
	"entry_price_source" "price_source",
	"visit_minutes" integer,
	"is_favorite" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_cache" (
	"key" varchar(255) PRIMARY KEY,
	"provider" varchar(40) NOT NULL,
	"payload" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trip_cities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_country_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"provider_ref" varchar(120),
	"position" varchar(64) NOT NULL,
	"arrival_date" date,
	"departure_date" date,
	"planned_nights" integer,
	"budget_amount" numeric(12,2),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trip_countries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"country_code" char(2) NOT NULL,
	"position" varchar(64) NOT NULL,
	"arrival_date" date,
	"departure_date" date,
	"planned_days" integer,
	"budget_amount" numeric(12,2),
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_countries_trip_country_uq" UNIQUE("trip_id","country_code")
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"cover_image_url" text,
	"start_date" date,
	"end_date" date,
	"planned_days" integer,
	"travelers" integer DEFAULT 1 NOT NULL,
	"budget_amount" numeric(12,2),
	"currency" char(3) DEFAULT 'BRL' NOT NULL,
	"travel_style" "travel_style",
	"status" "trip_status" DEFAULT 'PLANNING'::"trip_status" NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "place_categories_user_idx" ON "place_categories" ("user_id");--> statement-breakpoint
CREATE INDEX "place_lists_trip_idx" ON "place_lists" ("trip_id");--> statement-breakpoint
CREATE INDEX "places_trip_idx" ON "places" ("trip_id");--> statement-breakpoint
CREATE INDEX "places_city_idx" ON "places" ("city_id");--> statement-breakpoint
CREATE INDEX "places_category_idx" ON "places" ("category_id");--> statement-breakpoint
CREATE INDEX "provider_cache_expires_idx" ON "provider_cache" ("expires_at");--> statement-breakpoint
CREATE INDEX "trip_cities_country_idx" ON "trip_cities" ("trip_country_id");--> statement-breakpoint
CREATE INDEX "trip_countries_trip_idx" ON "trip_countries" ("trip_id");--> statement-breakpoint
CREATE INDEX "trips_user_idx" ON "trips" ("user_id");--> statement-breakpoint
ALTER TABLE "place_categories" ADD CONSTRAINT "place_categories_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "place_list_items" ADD CONSTRAINT "place_list_items_list_id_place_lists_id_fkey" FOREIGN KEY ("list_id") REFERENCES "place_lists"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "place_list_items" ADD CONSTRAINT "place_list_items_place_id_places_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "place_lists" ADD CONSTRAINT "place_lists_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_city_id_trip_cities_id_fkey" FOREIGN KEY ("city_id") REFERENCES "trip_cities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_category_id_place_categories_id_fkey" FOREIGN KEY ("category_id") REFERENCES "place_categories"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "trip_cities" ADD CONSTRAINT "trip_cities_trip_country_id_trip_countries_id_fkey" FOREIGN KEY ("trip_country_id") REFERENCES "trip_countries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "trip_countries" ADD CONSTRAINT "trip_countries_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;