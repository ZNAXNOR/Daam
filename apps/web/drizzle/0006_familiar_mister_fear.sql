CREATE TYPE "public"."issue_status" AS ENUM('DETECTED', 'SNAPSHOT_REQUESTED', 'SNAPSHOT_CAPTURED', 'RESOLVED');--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "status" "issue_status" DEFAULT 'DETECTED' NOT NULL;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "route_pattern" text;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "selector_version" text;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "error_type" text;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "install_hashes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "snapshot_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "dom_snippet" text;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "diagnostics_json" jsonb;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "telegram_notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reported_issues" ADD COLUMN "resolved_at" timestamp with time zone;