CREATE TYPE "budget_unit" AS ENUM('TOTAL', 'PER_NIGHT', 'PER_PERSON');--> statement-breakpoint
CREATE TYPE "conversion_source" AS ENUM('MANUAL', 'API_QUOTE', 'SAME_CURRENCY');--> statement-breakpoint
CREATE TYPE "cost_category" AS ENUM('ACCOMMODATION', 'TRANSPORT', 'FOOD', 'ACTIVITIES', 'SHOPPING', 'DOCUMENTS', 'OTHER');--> statement-breakpoint
CREATE TABLE "budget_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"city_id" uuid,
	"description" varchar(200) NOT NULL,
	"category" "cost_category" NOT NULL,
	"amount" numeric(12,2) NOT NULL,
	"currency" char(3) NOT NULL,
	"unit" "budget_unit" DEFAULT 'TOTAL'::"budget_unit" NOT NULL,
	"price_source" "price_source" DEFAULT 'ESTIMATE'::"price_source" NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"trip_id" uuid NOT NULL,
	"city_id" uuid,
	"activity_id" uuid,
	"description" varchar(200) NOT NULL,
	"category" "cost_category" NOT NULL,
	"amount" numeric(12,2) NOT NULL,
	"currency" char(3) NOT NULL,
	"date" date NOT NULL,
	"amount_in_trip_currency" numeric(12,2),
	"conversion_source" "conversion_source",
	"rate" double precision,
	"rate_date" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "savings_entries" (
	"trip_id" uuid,
	"month" char(7),
	"balance" numeric(12,2) NOT NULL,
	"note" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_entries_pkey" PRIMARY KEY("trip_id","month")
);
--> statement-breakpoint
CREATE TABLE "savings_goals" (
	"trip_id" uuid PRIMARY KEY,
	"target_amount" numeric(12,2),
	"currency" char(3) DEFAULT 'BRL' NOT NULL,
	"target_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "budget_items_trip_idx" ON "budget_items" ("trip_id");--> statement-breakpoint
CREATE INDEX "expenses_trip_date_idx" ON "expenses" ("trip_id","date");--> statement-breakpoint
ALTER TABLE "budget_items" ADD CONSTRAINT "budget_items_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "budget_items" ADD CONSTRAINT "budget_items_city_id_trip_cities_id_fkey" FOREIGN KEY ("city_id") REFERENCES "trip_cities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_city_id_trip_cities_id_fkey" FOREIGN KEY ("city_id") REFERENCES "trip_cities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_activity_id_activities_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "savings_entries" ADD CONSTRAINT "savings_entries_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_trip_id_trips_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE;