// Receipts database schema (Phase 1). Design notes: docs/schema.md.
//
// How to read this file:
// - pgTable('name', { columns }, (t) => [constraints]) defines one table.
// - Column names are written in camelCase here and become snake_case in Postgres
//   (createdAt -> created_at), because drizzle is configured with casing: 'snake_case'.
// - Tables whose rows get edited have a matching *_versions table. Both are built from the
//   same column function (e.g. hubColumns()), so the columns line up exactly and a database
//   trigger can copy the old row across on every update (see drizzle/*_triggers.sql).
import { sql } from 'drizzle-orm';
import {
	pgTable,
	pgEnum,
	uuid,
	text,
	integer,
	smallint,
	smallserial,
	bigserial,
	boolean,
	date,
	numeric,
	jsonb,
	timestamp,
	primaryKey,
	foreignKey,
	unique,
	check,
	index
} from 'drizzle-orm/pg-core';

// ---------- Enums: fixed lists of allowed values ----------

export const hubKind = pgEnum('hub_kind', ['question', 'claim']);
export const hubState = pgEnum('hub_state', ['active', 'merged']);
export const edgeRelation = pgEnum('edge_relation', ['part', 'supports', 'challenges', 'context', 'related']);
export const placementRelation = pgEnum('placement_relation', ['answer', 'context', 'supports', 'challenges']);
export const statementStatus = pgEnum('statement_status', ['current', 'provisional', 'disputed', 'superseded', 'retracted']);
export const sourceTier = pgEnum('source_tier', ['primary', 'peer_reviewed', 'secondary', 'commentary']);
export const tierSetBy = pgEnum('tier_set_by', ['auto', 'person']);
export const statementLinkKind = pgEnum('statement_link_kind', ['restates', 'derived_from']);
export const band = pgEnum('band', ['strong', 'moderate', 'weak', 'none']);
export const reasonCode = pgEnum('reason_code', ['empty', 'retracted', 'superseded', 'disputed', 'tier_cap', 'weaker_half', 'unchecked', 'provisional', 'indirect', 'strong', 'unsupported']);
// A hub's scores are kept per side; 'overall' is a question's band (its weakest part's).
export const scoreSide = pgEnum('score_side', ['answer', 'context', 'supports', 'challenges', 'overall']);

// ---------- Shared column sets ----------

const tz = () => timestamp({ withTimezone: true });

// Edited rows: who made them, who changed them last, and why.
const versioned = () => ({
	version: integer().notNull().default(1),
	createdBy: uuid().notNull(),
	createdAt: tz().notNull().defaultNow(),
	updatedBy: uuid().notNull(),
	updatedAt: tz().notNull().defaultNow(),
	editReason: text()
});

// Rows that are never deleted, only marked removed.
const removable = () => ({
	removedAt: tz(),
	removedBy: uuid(),
	removedReason: text()
});

// Every _versions table ends with these two columns, after a copy of the main table's columns.
const versionTail = () => ({
	validTo: tz().notNull().defaultNow(),
	versionId: bigserial({ mode: 'number' }).primaryKey()
});

// ---------- People ----------

export const users = pgTable('users', {
	id: uuid().primaryKey().defaultRandom(),
	email: text().notNull().unique(),
	passwordHash: text().notNull(),
	displayName: text().notNull(),
	emailVerifiedAt: tz(),
	isAdmin: boolean().notNull().default(false),
	createdAt: tz().notNull().defaultNow()
});

export const sessions = pgTable('sessions', {
	id: text().primaryKey(), // hash of the session token, never the token itself
	userId: uuid().notNull().references(() => users.id),
	expiresAt: tz().notNull()
});

// One-time links sent by email: confirming an address, or resetting a password.
// Like sessions, only a hash of the token is stored, so a database leak can't be used to log in.
export const emailTokenPurpose = pgEnum('email_token_purpose', ['verify_email', 'reset_password']);
export const emailTokens = pgTable('email_tokens', {
	id: text().primaryKey(), // hash of the token in the link
	userId: uuid().notNull().references(() => users.id),
	purpose: emailTokenPurpose().notNull(),
	email: text().notNull(), // the address it was sent to; a confirm link only counts for that address
	expiresAt: tz().notNull(),
	createdAt: tz().notNull().defaultNow()
});

// ---------- Hubs: questions and claims ----------

const hubColumns = () => ({
	id: uuid().notNull().defaultRandom(),
	slug: text().notNull(),
	text: text().notNull(),
	kind: hubKind().notNull(),
	summary: text(),
	state: hubState().notNull().default('active'),
	mergedInto: uuid(),
	...versioned()
});

export const hubs = pgTable('hubs', hubColumns(), (t) => [
	primaryKey({ columns: [t.id] }),
	unique().on(t.slug),
	foreignKey({ columns: [t.mergedInto], foreignColumns: [t.id] }),
	foreignKey({ columns: [t.createdBy], foreignColumns: [users.id] }),
	foreignKey({ columns: [t.updatedBy], foreignColumns: [users.id] })
]);

export const hubVersions = pgTable('hub_versions', { ...hubColumns(), ...versionTail() }, (t) => [
	index().on(t.id)
]);

// Hub-to-hub links: a question's parts, claims bearing on claims, related questions.
const hubEdgeColumns = () => ({
	id: uuid().notNull().defaultRandom(),
	parentHubId: uuid().notNull(),
	childHubId: uuid().notNull(),
	relation: edgeRelation().notNull(),
	prompt: text(), // for 'related': what the reader sees
	relevance: numeric({ precision: 3, scale: 2 }).notNull().default('1.00'),
	position: integer(),
	...versioned(),
	...removable()
});

export const hubEdges = pgTable('hub_edges', hubEdgeColumns(), (t) => [
	primaryKey({ columns: [t.id] }),
	unique().on(t.parentHubId, t.childHubId),
	foreignKey({ columns: [t.parentHubId], foreignColumns: [hubs.id] }),
	foreignKey({ columns: [t.childHubId], foreignColumns: [hubs.id] }),
	check('hub_edges_relevance_range', sql`${t.relevance} between 0 and 1`),
	check('hub_edges_not_self', sql`${t.parentHubId} <> ${t.childHubId}`)
]);

export const hubEdgeVersions = pgTable('hub_edge_versions', { ...hubEdgeColumns(), ...versionTail() }, (t) => [
	index().on(t.id)
]);

// ---------- Statements ----------

const statementColumns = () => ({
	id: uuid().notNull().defaultRandom(),
	text: text().notNull(),
	measureSeries: text(), // "measured how": e.g. CPI-U, all items
	measureStart: date(),
	measureEnd: date(),
	asOf: date(),
	status: statementStatus().notNull().default('current'),
	...versioned()
});

export const statements = pgTable('statements', statementColumns(), (t) => [
	primaryKey({ columns: [t.id] }),
	foreignKey({ columns: [t.createdBy], foreignColumns: [users.id] }),
	foreignKey({ columns: [t.updatedBy], foreignColumns: [users.id] }),
	check('statements_text_length', sql`char_length(${t.text}) between 1 and 280`)
]);

export const statementVersions = pgTable('statement_versions', { ...statementColumns(), ...versionTail() }, (t) => [
	index().on(t.id)
]);

export const statusEvents = pgTable('status_events', {
	id: bigserial({ mode: 'number' }).primaryKey(),
	statementId: uuid().notNull().references(() => statements.id),
	fromStatus: statementStatus().notNull(),
	toStatus: statementStatus().notNull(),
	relatedStatementId: uuid().references(() => statements.id), // conflicts with / replaced by
	reason: text().notNull(),
	knownSince: date().notNull(), // when the world learned it
	createdBy: uuid().notNull().references(() => users.id),
	createdAt: tz().notNull().defaultNow()
});

// ---------- Sources and datasets ----------

export const datasets = pgTable('datasets', {
	id: uuid().primaryKey().defaultRandom(),
	name: text().notNull().unique(), // e.g. BLS CPI-U, all items
	publisher: text().notNull(),
	url: text(),
	createdBy: uuid().notNull().references(() => users.id),
	createdAt: tz().notNull().defaultNow()
});

const sourceColumns = () => ({
	id: uuid().notNull().defaultRandom(),
	url: text().notNull(),
	archiveUrl: text(),
	title: text(),
	publisher: text(),
	publishedOn: date(),
	tier: sourceTier().notNull().default('commentary'),
	tierSetBy: tierSetBy().notNull().default('auto'),
	doi: text(),
	isRetracted: boolean().notNull().default(false),
	...versioned()
});

export const sources = pgTable('sources', sourceColumns(), (t) => [
	primaryKey({ columns: [t.id] }),
	unique().on(t.url),
	unique().on(t.doi),
	foreignKey({ columns: [t.createdBy], foreignColumns: [users.id] }),
	foreignKey({ columns: [t.updatedBy], foreignColumns: [users.id] })
]);

export const sourceVersions = pgTable('source_versions', { ...sourceColumns(), ...versionTail() }, (t) => [
	index().on(t.id)
]);

// Which sources back a statement, the exact quote, the fit of each source, and the data series
// this citation traces to. The dataset lives here, not on the source, because one article can
// cite several datasets (found while seeding the prototype).
const statementSourceColumns = () => ({
	id: uuid().notNull().defaultRandom(),
	statementId: uuid().notNull(),
	sourceId: uuid().notNull(),
	quote: text(),
	fit: numeric({ precision: 3, scale: 2 }), // empty = not checked yet, scored at settings.default_fit
	...versioned(),
	...removable(),
	datasetId: uuid() // added in migration 0002, so it sits after the shared columns
});

export const statementSources = pgTable('statement_sources', statementSourceColumns(), (t) => [
	primaryKey({ columns: [t.id] }),
	unique().on(t.statementId, t.sourceId),
	foreignKey({ columns: [t.statementId], foreignColumns: [statements.id] }),
	foreignKey({ columns: [t.sourceId], foreignColumns: [sources.id] }),
	foreignKey({ columns: [t.datasetId], foreignColumns: [datasets.id] }),
	check('statement_sources_fit_range', sql`${t.fit} is null or ${t.fit} between 0 and 1`)
]);

export const statementSourceVersions = pgTable(
	'statement_source_versions',
	{ ...statementSourceColumns(), ...versionTail() },
	(t) => [index().on(t.id)]
);

// Evidence links: statementId is supported by supporterStatementId. No loops (trigger).
export const statementLinks = pgTable(
	'statement_links',
	{
		statementId: uuid().notNull().references(() => statements.id),
		supporterStatementId: uuid().notNull().references(() => statements.id),
		kind: statementLinkKind().notNull().default('restates'),
		fit: numeric({ precision: 3, scale: 2 }),
		createdBy: uuid().notNull().references(() => users.id),
		createdAt: tz().notNull().defaultNow(),
		...removable()
	},
	(t) => [
		primaryKey({ columns: [t.statementId, t.supporterStatementId] }),
		check('statement_links_not_self', sql`${t.statementId} <> ${t.supporterStatementId}`),
		check('statement_links_fit_range', sql`${t.fit} is null or ${t.fit} between 0 and 1`)
	]
);

// People checking a citation: is the quote on the page, and does it support the statement?
// One check per person per citation (checking again replaces it). The citation's fit is the
// average of its checks; the person who added a citation can't check it.
export const checkVerdict = pgEnum('check_verdict', ['supports', 'partly', 'does_not_support', 'quote_missing']);
export const citationChecks = pgTable(
	'citation_checks',
	{
		id: uuid().primaryKey().defaultRandom(),
		statementSourceId: uuid()
			.notNull()
			.references(() => statementSources.id),
		userId: uuid()
			.notNull()
			.references(() => users.id),
		verdict: checkVerdict().notNull(),
		note: text(),
		createdAt: tz().notNull().defaultNow(),
		updatedAt: tz().notNull().defaultNow()
	},
	(t) => [unique().on(t.statementSourceId, t.userId), check('citation_checks_note_length', sql`length(${t.note}) <= 500`)]
);

// ---------- Placing statements on hubs ----------

export const topics = pgTable('topics', {
	id: smallserial().primaryKey(),
	name: text().notNull().unique()
});

const hubStatementColumns = () => ({
	id: uuid().notNull().defaultRandom(),
	hubId: uuid().notNull(),
	statementId: uuid().notNull(),
	topicId: smallint(),
	relation: placementRelation().notNull(),
	relevance: numeric({ precision: 3, scale: 2 }).notNull().default('1.00'),
	...versioned(),
	...removable()
});

export const hubStatements = pgTable('hub_statements', hubStatementColumns(), (t) => [
	primaryKey({ columns: [t.id] }),
	unique().on(t.hubId, t.statementId),
	foreignKey({ columns: [t.hubId], foreignColumns: [hubs.id] }),
	foreignKey({ columns: [t.statementId], foreignColumns: [statements.id] }),
	foreignKey({ columns: [t.topicId], foreignColumns: [topics.id] }),
	check('hub_statements_relevance_range', sql`${t.relevance} between 0 and 1`)
]);

export const hubStatementVersions = pgTable(
	'hub_statement_versions',
	{ ...hubStatementColumns(), ...versionTail() },
	(t) => [index().on(t.id)]
);

// ---------- Cached scores (recomputed from the tables above; never edited by hand) ----------

export const statementScores = pgTable('statement_scores', {
	statementId: uuid().primaryKey().references(() => statements.id),
	credibility: numeric({ precision: 4, scale: 3 }).notNull(),
	bestTier: sourceTier(),
	reasonCode: reasonCode().notNull(),
	reasonParams: jsonb(),
	computedAt: tz().notNull().defaultNow()
});

export const hubScores = pgTable(
	'hub_scores',
	{
		hubId: uuid().notNull().references(() => hubs.id),
		side: scoreSide().notNull(),
		strength: numeric({ precision: 4, scale: 3 }).notNull(),
		band: band().notNull(),
		independentItems: integer().notNull(),
		reasonCode: reasonCode().notNull(),
		reasonParams: jsonb(),
		computedAt: tz().notNull().defaultNow()
	},
	(t) => [primaryKey({ columns: [t.hubId, t.side] })]
);

// ---------- Scoring settings (values are inserted by the triggers migration) ----------

export const sourceTiers = pgTable('source_tiers', {
	tier: sourceTier().primaryKey(),
	weight: numeric({ precision: 4, scale: 3 }).notNull(),
	corroborationCap: numeric({ precision: 5, scale: 4 }).notNull()
});

export const statusWeights = pgTable('status_weights', {
	status: statementStatus().primaryKey(),
	weight: numeric({ precision: 3, scale: 2 }).notNull()
});

export const settings = pgTable('settings', {
	key: text().primaryKey(),
	value: numeric().notNull(),
	note: text()
});

// ---------- Accountability and usage ----------

export const adminLog = pgTable('admin_log', {
	id: bigserial({ mode: 'number' }).primaryKey(),
	adminId: uuid().notNull().references(() => users.id),
	action: text().notNull(),
	targetTable: text().notNull(),
	targetId: uuid().notNull(),
	reason: text().notNull(), // required: shown publicly
	createdAt: tz().notNull().defaultNow()
});

export const apiUsage = pgTable(
	'api_usage',
	{
		subject: text().notNull(), // user id, or a hashed IP for visitors
		day: date().notNull(),
		requests: integer().notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.subject, t.day] })]
);
