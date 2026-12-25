CREATE TABLE "uninstall_feedback" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "uninstall_feedback_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"reason" text NOT NULL,
	"comment" text,
	"extension_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
