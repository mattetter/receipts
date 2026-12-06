-- Checks that the database rules work. Run against a fresh, migrated database:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f drizzle/tests/triggers_test.sql
-- Everything runs inside a transaction that is rolled back, so it leaves no data behind.
-- Each check prints PASS or stops with an error. Safe to run on a seeded database too.
BEGIN;

INSERT INTO users (id, email, password_hash, display_name)
VALUES ('00000000-0000-0000-0000-000000000001', 'test@example.com', 'x', 'Tester');

-- History: editing a hub keeps the old wording.
INSERT INTO hubs (id, slug, text, kind, created_by, updated_by)
VALUES ('10000000-0000-0000-0000-000000000001', 'a', 'Old wording', 'claim',
        '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
UPDATE hubs SET text = 'New wording', edit_reason = 'typo' WHERE slug = 'a';
DO $$ BEGIN
	ASSERT (SELECT version FROM hubs WHERE slug = 'a') = 2, 'version should be 2';
	ASSERT (SELECT text FROM hub_versions WHERE slug = 'a') = 'Old wording', 'old wording should be kept';
	RAISE NOTICE 'PASS history';
END $$;

-- Loops: A > B > C is fine; C > A is refused; a 'related' link C > A is allowed.
INSERT INTO hubs (id, slug, text, kind, created_by, updated_by) VALUES
	('10000000-0000-0000-0000-000000000002', 'b', 'B', 'claim', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001'),
	('10000000-0000-0000-0000-000000000003', 'c', 'C', 'claim', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
INSERT INTO hub_edges (parent_hub_id, child_hub_id, relation, created_by, updated_by) VALUES
	('10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'supports', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001'),
	('10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', 'supports', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
DO $$ BEGIN
	BEGIN
		INSERT INTO hub_edges (parent_hub_id, child_hub_id, relation, created_by, updated_by) VALUES
			('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'challenges', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
		RAISE EXCEPTION 'FAIL: hub loop was allowed';
	EXCEPTION WHEN check_violation THEN
		RAISE NOTICE 'PASS hub loop refused';
	END;
	INSERT INTO hub_edges (parent_hub_id, child_hub_id, relation, prompt, created_by, updated_by) VALUES
		('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'related', 'See also', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
	RAISE NOTICE 'PASS related link may loop';
END $$;

-- Evidence chains: S1 supported by S2 supported by S3; S3 supported by S1 is refused.
INSERT INTO statements (id, text, created_by, updated_by) VALUES
	('20000000-0000-0000-0000-000000000001', 'S1', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001'),
	('20000000-0000-0000-0000-000000000002', 'S2', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001'),
	('20000000-0000-0000-0000-000000000003', 'S3', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
INSERT INTO statement_links (statement_id, supporter_statement_id, created_by) VALUES
	('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001'),
	('20000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001');
DO $$ BEGIN
	BEGIN
		INSERT INTO statement_links (statement_id, supporter_statement_id, created_by) VALUES
			('20000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
		RAISE EXCEPTION 'FAIL: evidence loop was allowed';
	EXCEPTION WHEN check_violation THEN
		RAISE NOTICE 'PASS evidence loop refused';
	END;
END $$;

-- Status: an event changes the statement's status and is kept in its history.
INSERT INTO status_events (statement_id, from_status, to_status, related_statement_id, reason, known_since, created_by)
VALUES ('20000000-0000-0000-0000-000000000001', 'current', 'superseded', '20000000-0000-0000-0000-000000000002',
        'Revised figure published', '2026-02-06', '00000000-0000-0000-0000-000000000001');
DO $$ BEGIN
	ASSERT (SELECT status FROM statements WHERE text = 'S1') = 'superseded', 'status should be superseded';
	ASSERT (SELECT count(*) FROM statement_versions WHERE text = 'S1') = 1, 'old status should be in history';
	BEGIN
		INSERT INTO status_events (statement_id, from_status, to_status, reason, known_since, created_by)
		VALUES ('20000000-0000-0000-0000-000000000001', 'current', 'disputed', 'stale', '2026-02-06', '00000000-0000-0000-0000-000000000001');
		RAISE EXCEPTION 'FAIL: event from the wrong status was allowed';
	EXCEPTION WHEN check_violation THEN
		RAISE NOTICE 'PASS status events';
	END;
END $$;

-- Limits: a statement over 280 characters is refused.
DO $$ BEGIN
	BEGIN
		INSERT INTO statements (text, created_by, updated_by)
		VALUES (repeat('x', 281), '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
		RAISE EXCEPTION 'FAIL: long statement was allowed';
	EXCEPTION WHEN check_violation THEN
		RAISE NOTICE 'PASS statement length';
	END;
END $$;

-- History survives added columns: statement_sources.dataset_id was added after its history
-- table's version_id, and editing it must still keep the old row.
INSERT INTO datasets (id, name, publisher, created_by)
VALUES ('30000000-0000-0000-0000-000000000001', 'Test series', 'Test agency', '00000000-0000-0000-0000-000000000001');
INSERT INTO sources (id, url, created_by, updated_by)
VALUES ('40000000-0000-0000-0000-000000000001', 'https://example.com/a', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
INSERT INTO statement_sources (statement_id, source_id, created_by, updated_by)
VALUES ('20000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001');
UPDATE statement_sources SET dataset_id = '30000000-0000-0000-0000-000000000001', fit = 0.9
WHERE source_id = '40000000-0000-0000-0000-000000000001';
DO $$ BEGIN
	ASSERT (SELECT dataset_id FROM statement_source_versions WHERE source_id = '40000000-0000-0000-0000-000000000001') IS NULL, 'history should hold the old (empty) dataset';
	ASSERT (SELECT fit FROM statement_source_versions WHERE source_id = '40000000-0000-0000-0000-000000000001') IS NULL, 'history should hold the old (empty) fit';
	ASSERT (SELECT version FROM statement_sources WHERE source_id = '40000000-0000-0000-0000-000000000001') = 2, 'version should be 2';
	RAISE NOTICE 'PASS history with added columns';
END $$;

ROLLBACK;
