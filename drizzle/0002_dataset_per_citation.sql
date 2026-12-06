ALTER TABLE "sources" DROP CONSTRAINT "sources_dataset_id_datasets_id_fk";
--> statement-breakpoint
ALTER TABLE "statement_source_versions" ADD COLUMN "dataset_id" uuid;--> statement-breakpoint
ALTER TABLE "statement_sources" ADD COLUMN "dataset_id" uuid;--> statement-breakpoint
ALTER TABLE "statement_sources" ADD CONSTRAINT "statement_sources_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_versions" DROP COLUMN "dataset_id";--> statement-breakpoint
ALTER TABLE "sources" DROP COLUMN "dataset_id";--> statement-breakpoint
-- Copy history by column NAME instead of position, so columns added later (like dataset_id
-- above, which lands after version_id in the history table) can never misalign.
CREATE OR REPLACE FUNCTION keep_history() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	cols text;
BEGIN
	IF NEW IS NOT DISTINCT FROM OLD THEN
		RETURN NEW; -- nothing changed, nothing to record
	END IF;
	SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO cols
	FROM pg_attribute
	WHERE attrelid = TG_RELID AND attnum > 0 AND NOT attisdropped;
	EXECUTE format('INSERT INTO %I (%s, valid_to) SELECT %s, now() FROM (SELECT ($1).*) AS old_row',
		TG_ARGV[0], cols, cols) USING OLD;
	NEW.id := OLD.id;                 -- identity and authorship never change
	NEW.created_by := OLD.created_by;
	NEW.created_at := OLD.created_at;
	NEW.version := OLD.version + 1;
	NEW.updated_at := now();
	RETURN NEW;
END $$;
