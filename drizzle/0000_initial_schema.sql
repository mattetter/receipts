CREATE TYPE "public"."band" AS ENUM('strong', 'moderate', 'weak', 'none');--> statement-breakpoint
CREATE TYPE "public"."edge_relation" AS ENUM('part', 'supports', 'challenges', 'context', 'related');--> statement-breakpoint
CREATE TYPE "public"."hub_kind" AS ENUM('question', 'claim');--> statement-breakpoint
CREATE TYPE "public"."hub_state" AS ENUM('active', 'merged');--> statement-breakpoint
CREATE TYPE "public"."placement_relation" AS ENUM('answer', 'context', 'supports', 'challenges');--> statement-breakpoint
CREATE TYPE "public"."reason_code" AS ENUM('empty', 'disputed', 'tier_cap', 'weaker_half', 'unchecked', 'provisional', 'strong');--> statement-breakpoint
CREATE TYPE "public"."score_side" AS ENUM('answer', 'context', 'supports', 'challenges', 'overall');--> statement-breakpoint
CREATE TYPE "public"."source_tier" AS ENUM('primary', 'peer_reviewed', 'secondary', 'commentary');--> statement-breakpoint
CREATE TYPE "public"."statement_link_kind" AS ENUM('restates', 'derived_from');--> statement-breakpoint
CREATE TYPE "public"."statement_status" AS ENUM('current', 'provisional', 'disputed', 'superseded', 'retracted');--> statement-breakpoint
CREATE TYPE "public"."tier_set_by" AS ENUM('auto', 'person');--> statement-breakpoint
CREATE TABLE "admin_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"admin_id" uuid NOT NULL,
	"action" text NOT NULL,
	"target_table" text NOT NULL,
	"target_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "api_usage" (
	"subject" text NOT NULL,
	"day" date NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "api_usage_subject_day_pk" PRIMARY KEY("subject","day")
);
--> statement-breakpoint
CREATE TABLE "datasets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"publisher" text NOT NULL,
	"url" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "datasets_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "hub_edge_versions" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"parent_hub_id" uuid NOT NULL,
	"child_hub_id" uuid NOT NULL,
	"relation" "edge_relation" NOT NULL,
	"prompt" text,
	"relevance" numeric(3, 2) DEFAULT '1.00' NOT NULL,
	"position" integer,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	"valid_to" timestamp with time zone DEFAULT now() NOT NULL,
	"version_id" bigserial PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hub_edges" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"parent_hub_id" uuid NOT NULL,
	"child_hub_id" uuid NOT NULL,
	"relation" "edge_relation" NOT NULL,
	"prompt" text,
	"relevance" numeric(3, 2) DEFAULT '1.00' NOT NULL,
	"position" integer,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	CONSTRAINT "hub_edges_id_pk" PRIMARY KEY("id"),
	CONSTRAINT "hub_edges_parentHubId_childHubId_unique" UNIQUE("parent_hub_id","child_hub_id"),
	CONSTRAINT "hub_edges_relevance_range" CHECK ("hub_edges"."relevance" between 0 and 1),
	CONSTRAINT "hub_edges_not_self" CHECK ("hub_edges"."parent_hub_id" <> "hub_edges"."child_hub_id")
);
--> statement-breakpoint
CREATE TABLE "hub_scores" (
	"hub_id" uuid NOT NULL,
	"side" "score_side" NOT NULL,
	"strength" numeric(4, 3) NOT NULL,
	"band" "band" NOT NULL,
	"independent_items" integer NOT NULL,
	"reason_code" "reason_code" NOT NULL,
	"reason_params" jsonb,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hub_scores_hub_id_side_pk" PRIMARY KEY("hub_id","side")
);
--> statement-breakpoint
CREATE TABLE "hub_statement_versions" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"hub_id" uuid NOT NULL,
	"statement_id" uuid NOT NULL,
	"topic_id" smallint,
	"relation" "placement_relation" NOT NULL,
	"relevance" numeric(3, 2) DEFAULT '1.00' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	"valid_to" timestamp with time zone DEFAULT now() NOT NULL,
	"version_id" bigserial PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hub_statements" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"hub_id" uuid NOT NULL,
	"statement_id" uuid NOT NULL,
	"topic_id" smallint,
	"relation" "placement_relation" NOT NULL,
	"relevance" numeric(3, 2) DEFAULT '1.00' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	CONSTRAINT "hub_statements_id_pk" PRIMARY KEY("id"),
	CONSTRAINT "hub_statements_hubId_statementId_unique" UNIQUE("hub_id","statement_id"),
	CONSTRAINT "hub_statements_relevance_range" CHECK ("hub_statements"."relevance" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "hub_versions" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"text" text NOT NULL,
	"kind" "hub_kind" NOT NULL,
	"summary" text,
	"state" "hub_state" DEFAULT 'active' NOT NULL,
	"merged_into" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"valid_to" timestamp with time zone DEFAULT now() NOT NULL,
	"version_id" bigserial PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hubs" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"text" text NOT NULL,
	"kind" "hub_kind" NOT NULL,
	"summary" text,
	"state" "hub_state" DEFAULT 'active' NOT NULL,
	"merged_into" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	CONSTRAINT "hubs_id_pk" PRIMARY KEY("id"),
	CONSTRAINT "hubs_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" numeric NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "source_tiers" (
	"tier" "source_tier" PRIMARY KEY NOT NULL,
	"weight" numeric(4, 3) NOT NULL,
	"corroboration_cap" numeric(5, 4) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_versions" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"archive_url" text,
	"title" text,
	"publisher" text,
	"published_on" date,
	"tier" "source_tier" DEFAULT 'commentary' NOT NULL,
	"tier_set_by" "tier_set_by" DEFAULT 'auto' NOT NULL,
	"doi" text,
	"dataset_id" uuid,
	"is_retracted" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"valid_to" timestamp with time zone DEFAULT now() NOT NULL,
	"version_id" bigserial PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"archive_url" text,
	"title" text,
	"publisher" text,
	"published_on" date,
	"tier" "source_tier" DEFAULT 'commentary' NOT NULL,
	"tier_set_by" "tier_set_by" DEFAULT 'auto' NOT NULL,
	"doi" text,
	"dataset_id" uuid,
	"is_retracted" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	CONSTRAINT "sources_id_pk" PRIMARY KEY("id"),
	CONSTRAINT "sources_url_unique" UNIQUE("url"),
	CONSTRAINT "sources_doi_unique" UNIQUE("doi")
);
--> statement-breakpoint
CREATE TABLE "statement_links" (
	"statement_id" uuid NOT NULL,
	"supporter_statement_id" uuid NOT NULL,
	"kind" "statement_link_kind" DEFAULT 'restates' NOT NULL,
	"fit" numeric(3, 2),
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	CONSTRAINT "statement_links_statement_id_supporter_statement_id_pk" PRIMARY KEY("statement_id","supporter_statement_id"),
	CONSTRAINT "statement_links_not_self" CHECK ("statement_links"."statement_id" <> "statement_links"."supporter_statement_id"),
	CONSTRAINT "statement_links_fit_range" CHECK ("statement_links"."fit" is null or "statement_links"."fit" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "statement_scores" (
	"statement_id" uuid PRIMARY KEY NOT NULL,
	"credibility" numeric(4, 3) NOT NULL,
	"best_tier" "source_tier",
	"reason_code" "reason_code" NOT NULL,
	"reason_params" jsonb,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statement_source_versions" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"quote" text,
	"fit" numeric(3, 2),
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	"valid_to" timestamp with time zone DEFAULT now() NOT NULL,
	"version_id" bigserial PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statement_sources" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"statement_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"quote" text,
	"fit" numeric(3, 2),
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_reason" text,
	CONSTRAINT "statement_sources_id_pk" PRIMARY KEY("id"),
	CONSTRAINT "statement_sources_statementId_sourceId_unique" UNIQUE("statement_id","source_id"),
	CONSTRAINT "statement_sources_fit_range" CHECK ("statement_sources"."fit" is null or "statement_sources"."fit" between 0 and 1)
);
--> statement-breakpoint
CREATE TABLE "statement_versions" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"measure_series" text,
	"measure_start" date,
	"measure_end" date,
	"as_of" date,
	"status" "statement_status" DEFAULT 'current' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	"valid_to" timestamp with time zone DEFAULT now() NOT NULL,
	"version_id" bigserial PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statements" (
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"text" text NOT NULL,
	"measure_series" text,
	"measure_start" date,
	"measure_end" date,
	"as_of" date,
	"status" "statement_status" DEFAULT 'current' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edit_reason" text,
	CONSTRAINT "statements_id_pk" PRIMARY KEY("id"),
	CONSTRAINT "statements_text_length" CHECK (char_length("statements"."text") between 1 and 280)
);
--> statement-breakpoint
CREATE TABLE "status_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"statement_id" uuid NOT NULL,
	"from_status" "statement_status" NOT NULL,
	"to_status" "statement_status" NOT NULL,
	"related_statement_id" uuid,
	"reason" text NOT NULL,
	"known_since" date NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status_weights" (
	"status" "statement_status" PRIMARY KEY NOT NULL,
	"weight" numeric(3, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" "smallserial" PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "topics_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name" text NOT NULL,
	"email_verified_at" timestamp with time zone,
	"is_admin" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "admin_log" ADD CONSTRAINT "admin_log_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_edges" ADD CONSTRAINT "hub_edges_parent_hub_id_hubs_id_fk" FOREIGN KEY ("parent_hub_id") REFERENCES "public"."hubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_edges" ADD CONSTRAINT "hub_edges_child_hub_id_hubs_id_fk" FOREIGN KEY ("child_hub_id") REFERENCES "public"."hubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_scores" ADD CONSTRAINT "hub_scores_hub_id_hubs_id_fk" FOREIGN KEY ("hub_id") REFERENCES "public"."hubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_statements" ADD CONSTRAINT "hub_statements_hub_id_hubs_id_fk" FOREIGN KEY ("hub_id") REFERENCES "public"."hubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_statements" ADD CONSTRAINT "hub_statements_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hub_statements" ADD CONSTRAINT "hub_statements_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hubs" ADD CONSTRAINT "hubs_merged_into_hubs_id_fk" FOREIGN KEY ("merged_into") REFERENCES "public"."hubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hubs" ADD CONSTRAINT "hubs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hubs" ADD CONSTRAINT "hubs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_links" ADD CONSTRAINT "statement_links_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_links" ADD CONSTRAINT "statement_links_supporter_statement_id_statements_id_fk" FOREIGN KEY ("supporter_statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_links" ADD CONSTRAINT "statement_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_scores" ADD CONSTRAINT "statement_scores_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_sources" ADD CONSTRAINT "statement_sources_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_sources" ADD CONSTRAINT "statement_sources_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statements" ADD CONSTRAINT "statements_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_events" ADD CONSTRAINT "status_events_statement_id_statements_id_fk" FOREIGN KEY ("statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_events" ADD CONSTRAINT "status_events_related_statement_id_statements_id_fk" FOREIGN KEY ("related_statement_id") REFERENCES "public"."statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_events" ADD CONSTRAINT "status_events_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hub_edge_versions_id_index" ON "hub_edge_versions" USING btree ("id");--> statement-breakpoint
CREATE INDEX "hub_statement_versions_id_index" ON "hub_statement_versions" USING btree ("id");--> statement-breakpoint
CREATE INDEX "hub_versions_id_index" ON "hub_versions" USING btree ("id");--> statement-breakpoint
CREATE INDEX "source_versions_id_index" ON "source_versions" USING btree ("id");--> statement-breakpoint
CREATE INDEX "statement_source_versions_id_index" ON "statement_source_versions" USING btree ("id");--> statement-breakpoint
CREATE INDEX "statement_versions_id_index" ON "statement_versions" USING btree ("id");