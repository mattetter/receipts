// Everything a hub page shows, loaded in a handful of queries and shaped into plain objects.
// Scores come from the cached score tables (npm run db:score); nothing is computed here except
// turning numbers into bands and reason codes into sentences.
import { and, eq, inArray, isNull, or } from 'drizzle-orm';
import { db } from './db/index.ts';
import * as t from './db/schema.ts';
import { loadRules } from './scoring.ts';
import { bandOf, type Band, type Reason, type Side, type Tier } from '../scoring/score.ts';
import { reasonSentence } from '../scoring/reasons.ts';
import { SOURCE_LABEL } from '../sources/recognize.ts';

const TIER_ORDER: Tier[] = ['primary', 'peer_reviewed', 'secondary', 'commentary'];

export interface SideView {
	band: Band;
	reason: string;
	statements: StatementView[];
}

export type Sides =
	| { kind: 'question'; answer: SideView; context: SideView }
	| { kind: 'claim'; supports: SideView; challenges: SideView; context: SideView };

export interface StatementView {
	id: string;
	text: string;
	band: Band;
	weight: number; // credibility × relevance, for ordering
	relevance: string | null; // shown when it doesn't bear directly on the hub
	status: string;
	unchecked: boolean;
	checked: boolean; // at least one source checked and found to support it
	reason: string | null; // shown when something holds it back
	measure: string | null;
	sourceLine: string | null;
	sources: { title: string | null; publisher: string | null; url: string; label: string }[];
}

export async function getHubPage(slug: string) {
	const [hub] = await db.select().from(t.hubs).where(eq(t.hubs.slug, slug));
	if (!hub) return null;
	if (hub.state === 'merged' && hub.mergedInto) {
		const [target] = await db.select({ slug: t.hubs.slug }).from(t.hubs).where(eq(t.hubs.id, hub.mergedInto));
		return { redirectTo: target?.slug ?? null } as const;
	}

	const rules = await loadRules(db);
	const sentence = (code: string, params: unknown) => reasonSentence({ code, params } as Reason);

	// Scores for this hub's sides.
	const scoreRows = await db.select().from(t.hubScores).where(eq(t.hubScores.hubId, hub.id));
	const scoreOf = (side: string) => scoreRows.find((r) => r.side === side);

	// Statements placed here, with their scores and topic.
	const placed = await db
		.select({
			id: t.statements.id,
			text: t.statements.text,
			status: t.statements.status,
			measureSeries: t.statements.measureSeries,
			measureStart: t.statements.measureStart,
			measureEnd: t.statements.measureEnd,
			relation: t.hubStatements.relation,
			relevance: t.hubStatements.relevance,
			topic: t.topics.name,
			credibility: t.statementScores.credibility,
			reasonCode: t.statementScores.reasonCode,
			reasonParams: t.statementScores.reasonParams
		})
		.from(t.hubStatements)
		.innerJoin(t.statements, eq(t.statements.id, t.hubStatements.statementId))
		.leftJoin(t.statementScores, eq(t.statementScores.statementId, t.statements.id))
		.leftJoin(t.topics, eq(t.topics.id, t.hubStatements.topicId))
		.where(and(eq(t.hubStatements.hubId, hub.id), isNull(t.hubStatements.removedAt)));

	// Their sources, best source type first.
	const ids = placed.map((p) => p.id);
	const citations = ids.length
		? await db
				.select({
					statementId: t.statementSources.statementId,
					fit: t.statementSources.fit,
					tier: t.sources.tier,
					title: t.sources.title,
					publisher: t.sources.publisher,
					url: t.sources.url
				})
				.from(t.statementSources)
				.innerJoin(t.sources, eq(t.sources.id, t.statementSources.sourceId))
				.where(and(inArray(t.statementSources.statementId, ids), isNull(t.statementSources.removedAt)))
		: [];

	function statementView(p: (typeof placed)[number]): StatementView {
		const cites = citations
			.filter((c) => c.statementId === p.id)
			.sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
		const best = cites[0];
		const credibility = Number(p.credibility ?? 0);
		// The "Not checked yet" tag already says what 'unchecked' would.
		const showReason = p.reasonCode && p.reasonCode !== 'strong' && p.reasonCode !== 'unchecked';
		const relevance = Number(p.relevance);
		return {
			id: p.id,
			text: p.text,
			band: bandOf(credibility, rules),
			weight: credibility * relevance,
			relevance: relevance >= 0.8 ? null : relevance >= 0.45 ? 'Partly relevant' : 'Background',
			status: p.status,
			unchecked: cites.length > 0 && cites.every((c) => c.fit === null),
			checked: cites.some((c) => c.fit !== null && Number(c.fit) >= 0.8),
			reason: showReason ? sentence(p.reasonCode!, p.reasonParams) : null,
			measure: p.measureSeries
				? [p.measureSeries, p.measureStart && p.measureEnd ? `${month(p.measureStart)} to ${month(p.measureEnd)}` : null]
						.filter(Boolean)
						.join(' · ')
				: null,
			sourceLine: best
				? `${SOURCE_LABEL[best.tier]}: ${best.publisher ?? best.title ?? 'source'}${cites.length > 1 ? `, +${cites.length - 1} more` : ''}`
				: null,
			sources: cites.map((c) => ({ title: c.title, publisher: c.publisher, url: c.url, label: SOURCE_LABEL[c.tier] }))
		};
	}

	function side(name: Side): SideView {
		const score = scoreOf(name);
		return {
			band: (score?.band ?? 'none') as Band,
			reason: score ? sentence(score.reasonCode, score.reasonParams) : 'No statements yet.',
			statements: placed
				.filter((p) => p.relation === name)
				.map(statementView)
				.sort((a, b) => b.weight - a.weight)
		};
	}

	// Parts of a question, each with its own coverage band.
	const partRows = await db
		.select({ slug: t.hubs.slug, text: t.hubs.text, band: t.hubScores.band, reasonCode: t.hubScores.reasonCode, reasonParams: t.hubScores.reasonParams })
		.from(t.hubEdges)
		.innerJoin(t.hubs, eq(t.hubs.id, t.hubEdges.childHubId))
		.leftJoin(t.hubScores, and(eq(t.hubScores.hubId, t.hubs.id), eq(t.hubScores.side, 'overall')))
		.where(and(eq(t.hubEdges.parentHubId, hub.id), eq(t.hubEdges.relation, 'part'), isNull(t.hubEdges.removedAt)))
		.orderBy(t.hubEdges.position);

	// Related questions, linked in either direction.
	const relatedRows = await db
		.select({ parent: t.hubEdges.parentHubId, child: t.hubEdges.childHubId, prompt: t.hubEdges.prompt })
		.from(t.hubEdges)
		.where(
			and(
				eq(t.hubEdges.relation, 'related'),
				isNull(t.hubEdges.removedAt),
				or(eq(t.hubEdges.parentHubId, hub.id), eq(t.hubEdges.childHubId, hub.id))
			)
		)
		.orderBy(t.hubEdges.position);
	const otherIds = [...new Set(relatedRows.map((r) => (r.parent === hub.id ? r.child : r.parent)))];
	const others = otherIds.length
		? await db.select({ id: t.hubs.id, slug: t.hubs.slug, text: t.hubs.text }).from(t.hubs).where(inArray(t.hubs.id, otherIds))
		: [];
	const related = otherIds.map((id) => {
		const h = others.find((o) => o.id === id)!;
		// Only the linking hub's own prompt reads right from this side.
		const own = relatedRows.find((r) => r.parent === hub.id && r.child === id);
		return { slug: h.slug, text: own?.prompt ?? h.text };
	});

	const overall = scoreOf('overall');
	return {
		hub: { slug: hub.slug, text: hub.text, kind: hub.kind, summary: hub.summary },
		topics: [...new Set(placed.map((p) => p.topic).filter((x): x is string => !!x))],
		overall: overall ? { band: overall.band as Band, reason: sentence(overall.reasonCode, overall.reasonParams) } : null,
		parts: partRows.map((p) => ({
			slug: p.slug,
			text: p.text,
			band: (p.band ?? 'none') as Band,
			reason: p.reasonCode ? sentence(p.reasonCode, p.reasonParams) : 'No statements yet.'
		})),
		sides: (hub.kind === 'question'
			? { kind: 'question', answer: side('answer'), context: side('context') }
			: { kind: 'claim', supports: side('supports'), challenges: side('challenges'), context: side('context') }) as Sides,
		related
	};
}

/** All active hubs with their headline band, for the home page. */
export async function listHubs() {
	const rows = await db
		.select({ slug: t.hubs.slug, text: t.hubs.text, kind: t.hubs.kind, side: t.hubScores.side, band: t.hubScores.band })
		.from(t.hubs)
		.leftJoin(t.hubScores, eq(t.hubScores.hubId, t.hubs.id))
		.where(eq(t.hubs.state, 'active'))
		.orderBy(t.hubs.createdAt);
	const hubs = new Map<string, { slug: string; text: string; kind: string; bands: Partial<Record<string, Band>> }>();
	for (const r of rows) {
		const h = hubs.get(r.slug) ?? { slug: r.slug, text: r.text, kind: r.kind, bands: {} };
		if (r.side && r.band) h.bands[r.side] = r.band as Band;
		hubs.set(r.slug, h);
	}
	return [...hubs.values()];
}

/** "2021-01-01" -> "Jan 2021" */
function month(date: string): string {
	const [y, m] = date.split('-').map(Number);
	return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}
