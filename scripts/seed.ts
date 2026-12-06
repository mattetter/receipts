// Load sample data into a development database:  npm run db:seed
//
// It WIPES every content table first (users, hubs, statements, sources, history...), then loads
// seed/prototype.json in one transaction: either all of it goes in, or none of it does.
// Scoring settings are left alone. Refuses to run when NODE_ENV is "production".
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import * as t from '../src/lib/server/db/schema';

type Seed = {
	datasets: { key: string; name: string; publisher: string; url: string | null }[];
	sources: { key: string; url: string; title: string; publisher: string; tier: 'primary' | 'peer_reviewed' | 'secondary' | 'commentary' }[];
	statements: {
		key: string;
		text: string;
		asOf: string | null;
		measure: { series: string; start: string; end: string } | null;
		sources: { source: string; dataset: string | null }[];
		status: { to: 'provisional' | 'disputed' | 'superseded' | 'retracted'; reason: string; related: string | null; knownSince: string } | null;
	}[];
	hubs: { key: string; slug: string; text: string; kind: 'question' | 'claim' }[];
	placements: { hub: string; statement: string; topic: string; relation: 'answer' | 'context' | 'supports' | 'challenges'; relevance: number }[];
	links: { statement: string; supporter: string; kind: 'restates' | 'derived_from' }[];
	related: { from: string; to: string; prompt: string }[];
};

if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed a production database.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (run with: npm run db:seed)');

const seed: Seed = JSON.parse(readFileSync(new URL('../seed/prototype.json', import.meta.url), 'utf8'));
const client = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const db = drizzle(client, { schema: t, casing: 'snake_case' });

// Looks up the database id for a key from the JSON (e.g. "F01"), failing loudly on a typo.
function idOf(map: Map<string, string>, key: string, what: string): string {
	const id = map.get(key);
	if (!id) throw new Error(`Unknown ${what} "${key}" in seed data`);
	return id;
}

await db.transaction(async (tx) => {
	// 1. Wipe content. TRUNCATE skips row triggers, so this doesn't fill the history tables.
	await tx.execute(sql`
		TRUNCATE hub_scores, statement_scores, status_events, statement_links, citation_checks,
			hub_statements, hub_statement_versions, statement_sources, statement_source_versions,
			sources, source_versions, datasets, statements, statement_versions,
			hub_edges, hub_edge_versions, hubs, hub_versions, topics,
			admin_log, api_usage, sessions, users
		RESTART IDENTITY CASCADE`);

	// 2. One account owns all seed content. Its password hash can never match a password.
	const [seeder] = await tx
		.insert(t.users)
		.values({ email: 'seed@receipts.invalid', passwordHash: '!', displayName: 'Receipts sample data' })
		.returning({ id: t.users.id });
	const by = { createdBy: seeder.id, updatedBy: seeder.id };

	// 3. Datasets and sources.
	const datasetIds = new Map<string, string>();
	for (const d of seed.datasets) {
		const [row] = await tx
			.insert(t.datasets)
			.values({ name: d.name, publisher: d.publisher, url: d.url, createdBy: seeder.id })
			.returning({ id: t.datasets.id });
		datasetIds.set(d.key, row.id);
	}
	const sourceIds = new Map<string, string>();
	for (const s of seed.sources) {
		const [row] = await tx
			.insert(t.sources)
			.values({ url: s.url, title: s.title, publisher: s.publisher, tier: s.tier, tierSetBy: 'person', ...by })
			.returning({ id: t.sources.id });
		sourceIds.set(s.key, row.id);
	}

	// 4. Statements and their sources. Every statement starts "current"; status changes come later
	//    as events, the same way the app will record them.
	const statementIds = new Map<string, string>();
	for (const s of seed.statements) {
		const [row] = await tx
			.insert(t.statements)
			.values({
				text: s.text,
				asOf: s.asOf,
				measureSeries: s.measure?.series,
				measureStart: s.measure?.start,
				measureEnd: s.measure?.end,
				...by
			})
			.returning({ id: t.statements.id });
		statementIds.set(s.key, row.id);
		for (const cite of s.sources) {
			await tx.insert(t.statementSources).values({
				statementId: row.id,
				sourceId: idOf(sourceIds, cite.source, 'source'),
				datasetId: cite.dataset ? idOf(datasetIds, cite.dataset, 'dataset') : null,
				...by
			});
		}
	}

	// 5. Hubs, topics, and statements placed on hubs.
	const hubIds = new Map<string, string>();
	for (const h of seed.hubs) {
		const [row] = await tx
			.insert(t.hubs)
			.values({ slug: h.slug, text: h.text, kind: h.kind, ...by })
			.returning({ id: t.hubs.id });
		hubIds.set(h.key, row.id);
	}
	const topicIds = new Map<string, number>();
	for (const name of new Set(seed.placements.map((p) => p.topic))) {
		const [row] = await tx.insert(t.topics).values({ name }).returning({ id: t.topics.id });
		topicIds.set(name, row.id);
	}
	for (const p of seed.placements) {
		await tx.insert(t.hubStatements).values({
			hubId: idOf(hubIds, p.hub, 'hub'),
			statementId: idOf(statementIds, p.statement, 'statement'),
			topicId: topicIds.get(p.topic),
			relation: p.relation,
			relevance: p.relevance.toFixed(2),
			...by
		});
	}

	// 6. Evidence links and related questions.
	for (const l of seed.links) {
		await tx.insert(t.statementLinks).values({
			statementId: idOf(statementIds, l.statement, 'statement'),
			supporterStatementId: idOf(statementIds, l.supporter, 'statement'),
			kind: l.kind,
			createdBy: seeder.id
		});
	}
	for (const [i, r] of seed.related.entries()) {
		await tx.insert(t.hubEdges).values({
			parentHubId: idOf(hubIds, r.from, 'hub'),
			childHubId: idOf(hubIds, r.to, 'hub'),
			relation: 'related',
			prompt: r.prompt,
			position: i,
			...by
		});
	}

	// 7. Status changes, through status_events (a trigger applies them to the statement).
	for (const s of seed.statements.filter((s) => s.status)) {
		await tx.insert(t.statusEvents).values({
			statementId: idOf(statementIds, s.key, 'statement'),
			fromStatus: 'current',
			toStatus: s.status!.to,
			relatedStatementId: s.status!.related ? idOf(statementIds, s.status!.related, 'statement') : null,
			reason: s.status!.reason,
			knownSince: s.status!.knownSince,
			createdBy: seeder.id
		});
	}
});

const counts = await client`
	SELECT (SELECT count(*) FROM hubs) AS hubs, (SELECT count(*) FROM statements) AS statements,
	       (SELECT count(*) FROM sources) AS sources, (SELECT count(*) FROM datasets) AS datasets,
	       (SELECT count(*) FROM hub_statements) AS placements, (SELECT count(*) FROM hub_edges) AS hub_links,
	       (SELECT count(*) FROM status_events) AS status_events`;
console.log('Seeded:', counts[0]);
await client.end();
