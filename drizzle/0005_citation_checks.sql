CREATE TYPE "public"."check_verdict" AS ENUM('supports', 'partly', 'does_not_support', 'quote_missing');--> statement-breakpoint
ALTER TYPE "public"."reason_code" ADD VALUE 'unsupported';--> statement-breakpoint
CREATE TABLE "citation_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"statement_source_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"verdict" "check_verdict" NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "citation_checks_statementSourceId_userId_unique" UNIQUE("statement_source_id","user_id"),
	CONSTRAINT "citation_checks_note_length" CHECK (length("citation_checks"."note") <= 500)
);
--> statement-breakpoint
ALTER TABLE "citation_checks" ADD CONSTRAINT "citation_checks_statement_source_id_statement_sources_id_fk" FOREIGN KEY ("statement_source_id") REFERENCES "public"."statement_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citation_checks" ADD CONSTRAINT "citation_checks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;