// Recompute every score and save them to statement_scores and hub_scores.
//
// The math lives in lib/scoring/score.ts; this file only loads its inputs and saves its outputs.
// It recomputes everything at once: simple, always consistent, and fast at Phase 1 sizes
// (a few thousand rows). If it ever gets slow, recompute only the hubs touched by an edit.
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as t from './db/schema.ts';
import { scoreEverything, type Rules, type Input, type Tier, type Status, type Citation, type StatementLink } from '../scoring/score.ts';

type DB = PostgresJsDatabase<typeof t>;

export async function loadRules(db: DB): Promise<Rules> {
	const [tierRows, statusRows, settingRows] = await Promise.all([
		db.select().from(t.sourceTiers),
		db.select().from(t.statusWeights),
		db.select().from(t.settings)
	]);
	const setting = (key: string) => {
		const row = settingRows.find((r) => r.key === key);
		if (!row) throw new Error(`Missing scoring setting "${key}"`);
		return Number(row.value);
	};
	return {
		tiers: Object.fromEntries(tierRows.map((r) => [r.tier, { weight: Number(r.weight), cap: Number(r.corroborationCap) }])) as Rules['tiers'],
		statusWeights: Object.fromEntries(statusRows.map((r) => [r.status, Number(r.weight)])) as Rules['statusWeights'],
		defaultFit: setting('default_fit'),
		bandStrong: setting('band_strong'),
		bandModerate: setting('band_moderate'),
		maxChainDepth: setting('max_chain_depth')
	};
}

export async function loadInput(db: DB): Promise<Input> {
	const num = (v: string | null) => (v === null ? null : Number(v));
	const [statementRows, citationRows, linkRows, hubRows, placementRows, edgeRows] = await Promise.all([
		db.select({ id: t.statements.id, status: t.statements.status }).from(t.statements),
		db
			.select({
				statementId: t.statementSources.statementId,
				sourceId: t.statementSources.sourceId,
				datasetId: t.statementSources.datasetId,
				fit: t.statementSources.fit,
				tier: t.sources.tier,
				retracted: t.sources.isRetracted
			})
			.from(t.statementSources)
			.innerJoin(t.sources, eq(t.sources.id, t.statementSources.sourceId))
			.where(isNull(t.statementSources.removedAt)),
		db.select().from(t.statementLinks).where(isNull(t.statementLinks.removedAt)),
		db.select({ id: t.hubs.id, kind: t.hubs.kind }).from(t.hubs).where(eq(t.hubs.state, 'active')),
		db.select().from(t.hubStatements).where(isNull(t.hubStatements.removedAt)),
		db
			.select()
			.from(t.hubEdges)
			.where(and(isNull(t.hubEdges.removedAt), ne(t.hubEdges.relation, 'related')))
	]);

	// Group citations and links under their statement.
	const citations = new Map<string, Citation[]>();
	for (const c of citationRows) {
		const list = citations.get(c.statementId) ?? [];
		list.push({ sourceId: c.sourceId, datasetId: c.datasetId, tier: c.tier as Tier, fit: num(c.fit), retracted: c.retracted });
		citations.set(c.statementId, list);
	}
	const links = new Map<string, StatementLink[]>();
	for (const l of linkRows) {
		const list = links.get(l.statementId) ?? [];
		list.push({ supporterId: l.supporterStatementId, kind: l.kind, fit: num(l.fit) });
		links.set(l.statementId, list);
	}

	return {
		statements: statementRows.map((s) => ({
			id: s.id,
			status: s.status as Status,
			citations: citations.get(s.id) ?? [],
			links: links.get(s.id) ?? []
		})),
		hubs: hubRows,
		placements: placementRows.map((p) => ({
			hubId: p.hubId,
			statementId: p.statementId,
			relation: p.relation,
			relevance: Number(p.relevance),
			topicId: p.topicId
		})),
		edges: edgeRows.map((e) => ({
			parentId: e.parentHubId,
			childId: e.childHubId,
			relation: e.relation as 'part' | 'supports' | 'challenges' | 'context',
			relevance: Number(e.relevance)
		}))
	};
}

/** Recompute all scores and replace the saved ones in one transaction. */
export async function recomputeScores(db: DB) {
	const [rules, input] = await Promise.all([loadRules(db), loadInput(db)]);
	const scores = scoreEverything(input, rules);

	const statementRows = [...scores.statements].map(([statementId, s]) => ({
		statementId,
		credibility: s.credibility.toFixed(3),
		bestTier: s.bestTier,
		reasonCode: s.reason.code,
		reasonParams: s.reason.params ?? null
	}));
	const hubRows = [...scores.hubs].flatMap(([hubId, h]) =>
		Object.entries(h.sides).map(([side, s]) => ({
			hubId,
			side: side as (typeof t.scoreSide.enumValues)[number],
			strength: s.strength.toFixed(3),
			band: s.band,
			independentItems: s.independentItems,
			reasonCode: s.reason.code,
			reasonParams: s.reason.params ?? null
		}))
	);

	await db.transaction(async (tx) => {
		await tx.delete(t.hubScores);
		await tx.delete(t.statementScores);
		if (statementRows.length) await tx.insert(t.statementScores).values(statementRows);
		if (hubRows.length) await tx.insert(t.hubScores).values(hubRows);
	});
	return { statements: statementRows.length, hubSides: hubRows.length };
}
