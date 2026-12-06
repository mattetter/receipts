-- Hand-written migration: rules the database enforces itself, so the app can't forget them.
-- Drizzle runs this file in pieces split at each "statement-breakpoint" line.

-- 1. HISTORY ------------------------------------------------------------------------------
-- Before any update to an edited table, copy the old row into its _versions table,
-- bump the version number, and stamp updated_at. TG_ARGV[0] is the versions table's name.
-- The versions tables list the main table's columns in the same order, then valid_to, then
-- version_id (which fills itself), so "($1).*, now()" lines up column for column.
CREATE OR REPLACE FUNCTION keep_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF NEW IS NOT DISTINCT FROM OLD THEN
		RETURN NEW; -- nothing changed, nothing to record
	END IF;
	EXECUTE format('INSERT INTO %I SELECT ($1).*, now()', TG_ARGV[0]) USING OLD;
	NEW.id := OLD.id;                 -- identity and authorship never change
	NEW.created_by := OLD.created_by;
	NEW.created_at := OLD.created_at;
	NEW.version := OLD.version + 1;
	NEW.updated_at := now();
	RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER hubs_history BEFORE UPDATE ON hubs
	FOR EACH ROW EXECUTE FUNCTION keep_history('hub_versions');
--> statement-breakpoint
CREATE TRIGGER hub_edges_history BEFORE UPDATE ON hub_edges
	FOR EACH ROW EXECUTE FUNCTION keep_history('hub_edge_versions');
--> statement-breakpoint
CREATE TRIGGER statements_history BEFORE UPDATE ON statements
	FOR EACH ROW EXECUTE FUNCTION keep_history('statement_versions');
--> statement-breakpoint
CREATE TRIGGER sources_history BEFORE UPDATE ON sources
	FOR EACH ROW EXECUTE FUNCTION keep_history('source_versions');
--> statement-breakpoint
CREATE TRIGGER statement_sources_history BEFORE UPDATE ON statement_sources
	FOR EACH ROW EXECUTE FUNCTION keep_history('statement_source_versions');
--> statement-breakpoint
CREATE TRIGGER hub_statements_history BEFORE UPDATE ON hub_statements
	FOR EACH ROW EXECUTE FUNCTION keep_history('hub_statement_versions');
--> statement-breakpoint

-- 2. NO LOOPS IN HUB LINKS -----------------------------------------------------------------
-- Walk down from the new child through existing links. If we reach the new parent, the link
-- would make a loop, so refuse it. 'related' links may loop and are skipped.
-- The advisory lock makes link writes take turns, so two at once can't sneak a loop through.
CREATE OR REPLACE FUNCTION hub_edges_no_loops() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF NEW.relation = 'related' OR NEW.removed_at IS NOT NULL THEN
		RETURN NEW;
	END IF;
	PERFORM pg_advisory_xact_lock(hashtext('hub_edges'));
	IF EXISTS (
		WITH RECURSIVE below(hub_id) AS (
			SELECT NEW.child_hub_id
			UNION
			SELECT e.child_hub_id
			FROM hub_edges e JOIN below b ON e.parent_hub_id = b.hub_id
			WHERE e.relation <> 'related' AND e.removed_at IS NULL AND e.id <> NEW.id
		)
		SELECT 1 FROM below WHERE hub_id = NEW.parent_hub_id
	) THEN
		RAISE EXCEPTION 'This link would make a loop: the parent is already below the child.'
			USING ERRCODE = 'check_violation';
	END IF;
	RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER hub_edges_no_loops BEFORE INSERT OR UPDATE OF parent_hub_id, child_hub_id, relation, removed_at
	ON hub_edges FOR EACH ROW EXECUTE FUNCTION hub_edges_no_loops();
--> statement-breakpoint

-- 3. NO LOOPS IN EVIDENCE CHAINS -------------------------------------------------------------
-- Same idea: walk from the new supporter through its own supporters. If we reach the statement
-- being supported, refuse.
CREATE OR REPLACE FUNCTION statement_links_no_loops() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	IF NEW.removed_at IS NOT NULL THEN
		RETURN NEW;
	END IF;
	PERFORM pg_advisory_xact_lock(hashtext('statement_links'));
	IF EXISTS (
		WITH RECURSIVE chain(statement_id) AS (
			SELECT NEW.supporter_statement_id
			UNION
			SELECT l.supporter_statement_id
			FROM statement_links l JOIN chain c ON l.statement_id = c.statement_id
			WHERE l.removed_at IS NULL
				AND NOT (l.statement_id = NEW.statement_id AND l.supporter_statement_id = NEW.supporter_statement_id)
		)
		SELECT 1 FROM chain WHERE statement_id = NEW.statement_id
	) THEN
		RAISE EXCEPTION 'This link would make a loop: the statement already supports its supporter.'
			USING ERRCODE = 'check_violation';
	END IF;
	RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER statement_links_no_loops BEFORE INSERT OR UPDATE OF statement_id, supporter_statement_id, removed_at
	ON statement_links FOR EACH ROW EXECUTE FUNCTION statement_links_no_loops();
--> statement-breakpoint

-- 4. STATUS CHANGES GO THROUGH status_events -----------------------------------------------
-- Recording an event updates the statement's status (which keep_history then records too).
-- The event must start from the statement's current status.
CREATE OR REPLACE FUNCTION apply_status_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	current_status statement_status;
BEGIN
	SELECT status INTO current_status FROM statements WHERE id = NEW.statement_id FOR UPDATE;
	IF current_status IS DISTINCT FROM NEW.from_status THEN
		RAISE EXCEPTION 'Status is %, not %.', current_status, NEW.from_status
			USING ERRCODE = 'check_violation';
	END IF;
	UPDATE statements
	SET status = NEW.to_status, updated_by = NEW.created_by, edit_reason = NEW.reason
	WHERE id = NEW.statement_id;
	RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER status_events_apply BEFORE INSERT ON status_events
	FOR EACH ROW EXECUTE FUNCTION apply_status_event();
--> statement-breakpoint

-- 5. SCORING SETTINGS ------------------------------------------------------------------------
-- Starting values, from docs/schema.md. Change them with an update, not by editing this file.
INSERT INTO source_tiers (tier, weight, corroboration_cap) VALUES
	('primary', 0.900, 0.9900),
	('peer_reviewed', 0.900, 0.9900),
	('secondary', 0.600, 0.6900),
	('commentary', 0.200, 0.3600);
--> statement-breakpoint
INSERT INTO status_weights (status, weight) VALUES
	('current', 1.00), ('provisional', 0.80), ('disputed', 0.50), ('superseded', 0.30), ('retracted', 0.00);
--> statement-breakpoint
INSERT INTO settings (key, value, note) VALUES
	('default_fit', 0.8, 'Fit used for a source nobody has checked yet'),
	('band_strong', 0.9, 'Strength at or above this shows Strong'),
	('band_moderate', 0.7, 'Strength at or above this shows Moderate; above 0 is Weak'),
	('max_chain_depth', 20, 'How far statement-to-statement chains are followed when scoring'),
	('best_per_side', 3, 'Statements shown per side before the rest collapse');
