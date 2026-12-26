CREATE TABLE "pending_price_observations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pending_price_observations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"product_id" integer NOT NULL,
	"location_key" text DEFAULT '' NOT NULL,
	"deal_price" integer NOT NULL,
	"mrp" integer,
	"source_confidence" text DEFAULT 'pdp_dom' NOT NULL,
	"reporter_hash" text NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "price_history" ADD COLUMN "source_confidence" text;--> statement-breakpoint
ALTER TABLE "pending_price_observations" ADD CONSTRAINT "pending_price_observations_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pending_price_observations_product_location_expires_idx" ON "pending_price_observations" USING btree ("product_id","location_key","expires_at");