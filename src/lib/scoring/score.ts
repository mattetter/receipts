// Evidence scoring: pure functions, no database. docs/schema.md "Scoring" is the spec.
//
// The flow:
//   1. Each statement gets a credibility from its own sources, or from statements it rests on.
//   2. Each side of a hub (answer, context, supports, challenges) is as strong as its best-supported item.
//   3. A question's "overall" band is its weakest part.
//   4. Every score gets a reason code saying what holds it back (turned into a sentence in reasons.ts).
//
// Volume never wins. Independent sources backing ONE statement add up, but only toward a cap set by
// the best source's type, and citations of the same dataset count once. Different statements never
// add up: Biden's inflation figure doesn't make Trump's more certain, so a side is only as strong as
// its best-supported statement.

export type Tier = 'primary' | 'peer_reviewed' | 'secondary' | 'commentary';
export type Status = 'current' | 'provisional' | 'disputed' | 'superseded' | 'retracted';
export type Band = 'strong' | 'moderate' | 'weak' | 'none';
export type Side = 'answer' | 'context' | 'supports' | 'challenges';
export type ReasonCode =
	| 'empty'
	| 'retracted'
	| 'superseded'
	| 'disputed'
	| 'tier_cap'
	| 'weaker_half'
	| 'unchecked'
	| 'provisional'
	| 'indirect'
	| 'strong'
	| 'unsupported';

export interface Rules {
	tiers: Record<Tier, { weight: number; cap: number }>;
	statusWeights: Record<Status, number>;
	defaultFit: number; // used when nobody has checked that a source says what the statement says
	bandStrong: number;
	bandModerate: number;
	maxChainDepth: number;
}

// ---------- Inputs (what the database loader hands us) ----------

export interface Citation {
	sourceId: string;
	datasetId: string | null;
	tier: Tier;
	fit: number | null; // null = not checked yet
	retracted: boolean;
}

export interface StatementLink {
	supporterId: string;
	kind: 'restates' | 'derived_from';
	fit: number | null;
}

export interface StatementInput {
	id: string;
	status: Status;
	citations: Citation[];
	links: StatementLink[];
}

export interface HubInput {
	id: string;
	kind: 'question' | 'claim';
}

export interface Placement {
	hubId: string;
	statementId: string;
	relation: Side;
	relevance: number;
	topicId: number | null;
}

export interface HubEdge {
	parentId: string;
	childId: string;
	relation: 'part' | 'supports' | 'challenges' | 'context'; // 'related' links don't score
	relevance: number;
}

export interface Input {
	statements: StatementInput[];
	hubs: HubInput[];
	placements: Placement[];
	edges: HubEdge[];
}

// ---------- Outputs ----------

export interface Reason {
	code: ReasonCode;
	params?: { tier?: Tier; n?: number; partId?: string; topicId?: number | null };
}

export interface StatementScore {
	credibility: number;
	bestTier: Tier | null; // source type of whatever decided the score
	reason: Reason;
}

export interface SideScore {
	strength: number;
	band: Band;
	independentItems: number;
	reason: Reason;
}

export interface HubScore {
	sides: Partial<Record<Side | 'overall', SideScore>>;
}

export interface Scores {
	statements: Map<string, StatementScore>;
	hubs: Map<string, HubScore>;
}

// ---------- Small helpers ----------

/** An item to combine: how much it weighs, its source type, and what it rests on. */
export interface Item {
	weight: number;
	tier: Tier;
	key: string; // items with the same key are not independent, so only the strongest counts
}

export interface Combined<T extends Item> {
	strength: number;
	count: number; // independent items that counted
	best: T | null;
}

/**
 * Combine evidence. The strongest item sets the base; each other independent item closes part
 * of the gap between that base and the cap for the best item's source type.
 *   1 official record (0.90)            -> 0.90
 *   2 independent studies               -> 0.90 + (0.99 - 0.90) * 0.90 = 0.98
 *   20 opinion pieces (0.20 each)       -> never above 0.36
 */
export function combine<T extends Item>(items: T[], rules: Rules): Combined<T> {
	const strongestPerKey = new Map<string, T>();
	for (const item of items) {
		if (item.weight <= 0) continue;
		const seen = strongestPerKey.get(item.key);
		if (!seen || item.weight > seen.weight) strongestPerKey.set(item.key, item);
	}
	const groups = [...strongestPerKey.values()].sort((a, b) => b.weight - a.weight);
	if (groups.length === 0) return { strength: 0, count: 0, best: null };

	const [best, ...others] = groups;
	const cap = Math.max(rules.tiers[best.tier].cap, best.weight);
	const othersMissChance = others.reduce((product, item) => product * (1 - item.weight), 1);
	const strength = best.weight + (cap - best.weight) * (1 - othersMissChance);
	return { strength, count: groups.length, best };
}

export function bandOf(strength: number, rules: Rules): Band {
	const s = round(strength); // band what readers see, so 0.8996 shown as 0.900 is Strong
	if (s >= rules.bandStrong) return 'strong';
	if (s >= rules.bandModerate) return 'moderate';
	if (s > 0) return 'weak';
	return 'none';
}

export function round(n: number): number {
	return Math.round(n * 1000) / 1000;
}

const BAND_RANK: Record<Band, number> = { none: 0, weak: 1, moderate: 2, strong: 3 };
const LOW_TIERS: Tier[] = ['secondary', 'commentary'];

// ---------- Step 1: statement credibility ----------

/** What decided a statement's credibility, kept for reasons and for grouping on hubs. */
interface RawStatement {
	credibility: number;
	bestTier: Tier | null;
	sources: number; // independent sources behind the score
	via: 'none' | 'own' | 'restates' | 'derived_from';
	status: Status;
	hasEvidence: boolean;
}

function scoreStatements(statements: StatementInput[], rules: Rules): Map<string, RawStatement> {
	const byId = new Map(statements.map((s) => [s.id, s]));
	const done = new Map<string, RawStatement>();
	const inProgress = new Set<string>();
	const nothing = (status: Status): RawStatement => ({
		credibility: 0, bestTier: null, sources: 0, via: 'none', status, hasEvidence: false
	});

	function visit(id: string, depth: number): RawStatement {
		const cached = done.get(id);
		if (cached) return cached;
		const s = byId.get(id);
		if (!s) return nothing('current');
		// The database refuses loops, but never trust that inside a recursive function.
		if (inProgress.has(id) || depth > rules.maxChainDepth) return nothing(s.status);
		inProgress.add(id);

		// Own sources.
		const own = combine(
			s.citations.map((c) => ({
				weight: c.retracted ? 0 : rules.tiers[c.tier].weight * (c.fit ?? rules.defaultFit),
				tier: c.tier,
				key: c.datasetId ? `dataset:${c.datasetId}` : `source:${c.sourceId}`
			})),
			rules
		);
		let pick: Omit<RawStatement, 'status' | 'hasEvidence'> = own.best
			? { credibility: own.strength, bestTier: own.best.tier, sources: own.count, via: 'own' }
			: { credibility: 0, bestTier: null, sources: 0, via: 'none' };

		// Each link is worth the weaker of how well it fits and how credible the supporter is.
		const linked = s.links.map((l) => {
			const sup = visit(l.supporterId, depth + 1);
			return { kind: l.kind, value: Math.min(l.fit ?? rules.defaultFit, sup.credibility), sup };
		});
		// "restates": the strongest supporter carries it.
		for (const l of linked.filter((l) => l.kind === 'restates')) {
			if (l.value > pick.credibility) {
				pick = { credibility: l.value, bestTier: l.sup.bestTier, sources: l.sup.sources, via: 'restates' };
			}
		}
		// "derived_from" (e.g. a comparison of two figures): only as strong as its weakest input.
		const inputs = linked.filter((l) => l.kind === 'derived_from');
		if (inputs.length > 0) {
			const weakest = inputs.reduce((a, b) => (b.value < a.value ? b : a));
			if (weakest.value > pick.credibility) {
				pick = { credibility: weakest.value, bestTier: weakest.sup.bestTier, sources: weakest.sup.sources, via: 'derived_from' };
			}
		}

		inProgress.delete(id);
		const result: RawStatement = {
			...pick,
			credibility: pick.credibility * rules.statusWeights[s.status],
			status: s.status,
			hasEvidence: s.citations.length > 0 || s.links.length > 0
		};
		done.set(id, result);
		return result;
	}

	for (const s of statements) visit(s.id, 0);
	return done;
}

// ---------- Step 2 and 3: hub sides and overall ----------

/** A thing on a hub side: a statement placement or a child claim. */
interface SideItem {
	weight: number;
	tier: Tier;
	sources: number; // independent sources behind this item
	relevance: number;
	statement?: RawStatement;
}

interface RawSide {
	strength: number;
	band: Band;
	count: number; // independent sources behind the best item
	best: SideItem | null;
	from?: { partId?: string; topicId?: number | null }; // for overall: which part or topic was weakest
}

const SIDES_FOR: Record<HubInput['kind'], Side[]> = {
	question: ['answer', 'context'],
	claim: ['supports', 'challenges', 'context']
};

function scoreHubs(input: Input, statements: Map<string, RawStatement>, rules: Rules) {
	const hubsById = new Map(input.hubs.map((h) => [h.id, h]));
	const done = new Map<string, Map<Side | 'overall', RawSide>>();
	const inProgress = new Set<string>();

	// A side is as strong as its best-supported item. (Statements that restate each other already
	// share credibility through their links, so they need no special handling here.)
	function sideFrom(items: SideItem[]): RawSide {
		const best = items.filter((i) => i.weight > 0).reduce<SideItem | null>((a, b) => (!a || b.weight > a.weight ? b : a), null);
		const strength = best?.weight ?? 0;
		return { strength, band: bandOf(strength, rules), count: best?.sources ?? 0, best };
	}

	function placementItems(hubId: string, side: Side, topicId?: number | null): SideItem[] {
		return input.placements
			.filter((p) => p.hubId === hubId && p.relation === side && (topicId === undefined || p.topicId === topicId))
			.map((p) => {
				const st = statements.get(p.statementId);
				if (!st) return null;
				return { weight: st.credibility * p.relevance, tier: st.bestTier ?? 'commentary', sources: st.sources, relevance: p.relevance, statement: st };
			})
			.filter((i): i is NonNullable<typeof i> => i !== null && i.weight > 0);
	}

	function visit(hubId: string): Map<Side | 'overall', RawSide> {
		const cached = done.get(hubId);
		if (cached) return cached;
		const hub = hubsById.get(hubId);
		const sides = new Map<Side | 'overall', RawSide>();
		if (!hub || inProgress.has(hubId)) return sides;
		inProgress.add(hubId);

		for (const side of SIDES_FOR[hub.kind]) {
			const items = placementItems(hubId, side);
			// A child claim counts on its parent's supports/challenges side, weighed by how well
			// it holds up: its Supports strength, reduced by its Challenges strength.
			if (side === 'supports' || side === 'challenges') {
				for (const e of input.edges.filter((e) => e.parentId === hubId && e.relation === side)) {
					const child = visit(e.childId);
					const sup = child.get('supports');
					const chal = child.get('challenges');
					if (!sup?.best) continue;
					items.push({
						weight: sup.strength * (1 - (chal?.strength ?? 0)) * e.relevance,
						tier: sup.best.tier,
						sources: sup.count,
						relevance: e.relevance
					});
				}
			}
			// A linked hub that gives background counts on the context side by how well covered it is.
			// (Context never feeds a question's overall band, so it can't inflate the answer.)
			if (side === 'context') {
				for (const e of input.edges.filter((e) => e.parentId === hubId && e.relation === 'context')) {
					const c = coverageOf(e.childId);
					if (!c?.best) continue;
					items.push({ weight: c.strength * e.relevance, tier: c.best.tier, sources: c.count, relevance: e.relevance });
				}
			}
			sides.set(side, sideFrom(items));
		}

		if (hub.kind === 'question') sides.set('overall', overallOf(hubId, sides));
		inProgress.delete(hubId);
		done.set(hubId, sides);
		return sides;
	}

	// How well covered a linked hub is: a question's overall band, or a claim's better-evidenced side.
	function coverageOf(hubId: string): RawSide | undefined {
		const sides = visit(hubId);
		if (hubsById.get(hubId)?.kind === 'question') return sides.get('overall');
		const sup = sides.get('supports');
		const chal = sides.get('challenges');
		return (chal?.strength ?? 0) > (sup?.strength ?? 0) ? chal : sup;
	}

	// A question is only as well covered as its weakest part. With no parts, its answer
	// statements are grouped by topic instead, and the weakest topic decides.
	function overallOf(hubId: string, sides: Map<Side | 'overall', RawSide>): RawSide {
		const parts = input.edges.filter((e) => e.parentId === hubId && e.relation === 'part');
		const candidates: RawSide[] = [];
		if (parts.length > 0) {
			for (const p of parts) {
				candidates.push({ ...(coverageOf(p.childId) ?? sideFrom([])), from: { partId: p.childId } });
			}
		} else {
			const topics = new Set(input.placements.filter((p) => p.hubId === hubId && p.relation === 'answer').map((p) => p.topicId));
			for (const topicId of topics) {
				candidates.push({ ...sideFrom(placementItems(hubId, 'answer', topicId)), from: { topicId } });
			}
		}
		if (candidates.length === 0) return { ...(sides.get('answer') ?? sideFrom([])) };
		return candidates.reduce((a, b) => (b.strength < a.strength ? b : a));
	}

	for (const h of input.hubs) visit(h.id);
	return done;
}

// ---------- Step 4: reasons ----------

/**
 * What holds a score back, first match wins (docs/schema.md "Band reasons").
 * `bandIfChecked` is the band the same score would get if every unchecked source fit perfectly:
 * if that's higher, "nobody has checked yet" is what's holding it down.
 */
function reasonFor(
	best: { tier: Tier | null; statement?: RawStatement; relevance?: number } | null,
	hasAnything: boolean,
	band: Band,
	bandIfChecked: Band,
	count: number
): Reason {
	if (!hasAnything || !best) return { code: 'empty' };
	const st = best.statement;
	const tier = best.tier ?? undefined;
	if (st?.status === 'retracted') return { code: 'retracted' };
	// Has sources, but checkers found none of them support it.
	if (st && st.hasEvidence && st.credibility === 0) return { code: 'unsupported' };
	if (st?.status === 'superseded') return { code: 'superseded' };
	if (st?.status === 'disputed') return { code: 'disputed' };
	if (tier && LOW_TIERS.includes(tier)) return { code: 'tier_cap', params: { tier } };
	if (st?.via === 'derived_from') return { code: 'weaker_half', params: { tier } };
	if (BAND_RANK[bandIfChecked] > BAND_RANK[band]) return { code: 'unchecked', params: { tier } };
	if (st?.status === 'provisional') return { code: 'provisional' };
	if (band !== 'strong' && (best.relevance ?? 1) < 1) return { code: 'indirect', params: { tier } };
	return { code: 'strong', params: { tier, n: count } };
}

// ---------- Everything together ----------

export function scoreEverything(input: Input, rules: Rules): Scores {
	// Score twice: as entered, and as if every unchecked fit were perfect. The second run is
	// only used to tell whether unchecked sources are what hold a band down.
	const checkedRules = { ...rules, defaultFit: 1 };
	const statements = scoreStatements(input.statements, rules);
	const statementsIfChecked = scoreStatements(input.statements, checkedRules);
	const hubs = scoreHubs(input, statements, rules);
	const hubsIfChecked = scoreHubs(input, statementsIfChecked, checkedRules);

	const result: Scores = { statements: new Map(), hubs: new Map() };

	for (const [id, st] of statements) {
		const band = bandOf(st.credibility, rules);
		const bandIfChecked = bandOf(statementsIfChecked.get(id)!.credibility, rules);
		result.statements.set(id, {
			credibility: round(st.credibility),
			bestTier: st.bestTier,
			reason: reasonFor({ tier: st.bestTier, statement: st }, st.hasEvidence, band, bandIfChecked, st.sources)
		});
	}

	for (const [hubId, sides] of hubs) {
		const out: HubScore = { sides: {} };
		for (const [side, raw] of sides) {
			const bandIfChecked = hubsIfChecked.get(hubId)?.get(side)?.band ?? raw.band;
			const reason = reasonFor(raw.best, raw.count > 0, raw.band, bandIfChecked, raw.count);
			if (raw.from) reason.params = { ...reason.params, ...raw.from };
			out.sides[side] = { strength: round(raw.strength), band: raw.band, independentItems: raw.count, reason };
		}
		result.hubs.set(hubId, out);
	}
	return result;
}
