CREATE TYPE "public"."marketplace_vertical" AS ENUM('ecommerce', 'quick_commerce', 'pharma', 'lab_test');--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "vertical" "marketplace_vertical" DEFAULT 'ecommerce' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "attributes" jsonb;