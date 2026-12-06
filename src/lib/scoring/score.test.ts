// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combine, scoreEverything, type Rules, type Citation, type Input, type Tier } from './score.ts';
import { reasonSentence } from './reasons.ts';

// Same values the triggers migration puts in the database.
const rules: Rules = {
	tiers: {
		primary: { weight: 0.9, cap: 0.99 },
		peer_reviewed: { weight: 0.9, cap: 0.99 },
		secondary: { weight: 0.6, cap: 0.69 },
		commentary: { weight: 0.2, cap: 0.36 }
	},
	statusWeights: { current: 1, provisional: 0.8, disputed: 0.5, superseded: 0.3, retracted: 0 },
	defaultFit: 0.8,
	bandStrong: 0.9,
	bandModerate: 0.7,
	maxChainDepth: 20
};

let n = 0;
/** A checked citation (fit 1) from its own independent source, unless told otherwise. */
const cite = (tier: Tier, extra: Partial<Citation> = {}): Citation => ({
	sourceId: `src${++n}`, datasetId: null, tier, fit: 1, retracted: false, ...extra
});
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.005, `${actual} ≈ ${expected}`);

/** Score one statement with the given citations. */
function one(citations: Citation[], status: Input['statements'][0]['status'] = 'current') {
	return scoreEverything({ statements: [{ id: 'a', status, citations, links: [] }], hubs: [], placements: [], edges: [] }, rules)
		.statements.get('a')!;
}

test('the worked examples in docs/schema.md', () => {
	close(one([cite('primary')]).credibility, 0.9);
	close(one([cite('peer_reviewed'), cite('peer_reviewed')]).credibility, 0.98);
	close(one(Array.from({ length: 5 }, () => cite('secondary'))).credibility, 0.69);
	close(one(Array.from({ length: 20 }, () => cite('commentary'))).credibility, 0.36);
	close(one([cite('primary', { fit: null })]).credibility, 0.72);
});

test('volume never beats quality: 20 opinion pieces lose to one study', () => {
	const crowd = one(Array.from({ length: 20 }, () => cite('commentary')));
	const study = one([cite('peer_reviewed')]);
	assert.ok(crowd.credibility < study.credibility);
	// Even a hundred news reports stay below Moderate.
	assert.ok(one(Array.from({ length: 100 }, () => cite('secondary'))).credibility < rules.bandModerate);
});

test('sources tracing to the same dataset count once', () => {
	const sameData = one([cite('secondary', { datasetId: 'cpi' }), cite('secondary', { datasetId: 'cpi' })]);
	close(sameData.credibility, 0.6);
	const r = combine([{ weight: 0.6, tier: 'secondary', key: 'x' }, { weight: 0.5, tier: 'secondary', key: 'x' }], rules);
	assert.equal(r.count, 1);
});

test('status scales credibility; retracted sources count for nothing', () => {
	close(one([cite('primary')], 'disputed').credibility, 0.45);
	close(one([cite('primary', { retracted: true }), cite('secondary')]).credibility, 0.6);
	assert.equal(one([cite('primary')], 'retracted').credibility, 0);
});

test('a chain is as strong as its weakest link', () => {
	// c rests on b, b rests on a; a has an official record; link b->a was only checked at 0.75.
	const input: Input = {
		statements: [
			{ id: 'a', status: 'current', citations: [cite('primary')], links: [] },
			{ id: 'b', status: 'current', citations: [], links: [{ supporterId: 'a', kind: 'restates', fit: 0.75 }] },
			{ id: 'c', status: 'current', citations: [], links: [{ supporterId: 'b', kind: 'restates', fit: 1 }] }
		],
		hubs: [], placements: [], edges: []
	};
	const s = scoreEverything(input, rules).statements;
	close(s.get('b')!.credibility, 0.75);
	close(s.get('c')!.credibility, 0.75);
	assert.equal(s.get('c')!.bestTier, 'primary');
});

test('a comparison takes its weaker half', () => {
	const input: Input = {
		statements: [
			{ id: 'record', status: 'current', citations: [cite('primary')], links: [] },
			{ id: 'news', status: 'current', citations: [cite('secondary')], links: [] },
			{ id: 'cmp', status: 'current', citations: [], links: [
				{ supporterId: 'record', kind: 'derived_from', fit: 1 },
				{ supporterId: 'news', kind: 'derived_from', fit: 1 }
			] }
		],
		hubs: [], placements: [], edges: []
	};
	const cmp = scoreEverything(input, rules).statements.get('cmp')!;
	close(cmp.credibility, 0.6);
	assert.equal(cmp.bestTier, 'secondary');
});

test('a loop that slipped past the database does not hang or inflate', () => {
	const input: Input = {
		statements: [
			{ id: 'a', status: 'current', citations: [cite('commentary')], links: [{ supporterId: 'b', kind: 'restates', fit: 1 }] },
			{ id: 'b', status: 'current', citations: [], links: [{ supporterId: 'a', kind: 'restates', fit: 1 }] }
		],
		hubs: [], placements: [], edges: []
	};
	close(scoreEverything(input, rules).statements.get('a')!.credibility, 0.2);
});

test('hub sides: relevance scales items; different statements do not add up', () => {
	const input: Input = {
		statements: [
			{ id: 's1', status: 'current', citations: [cite('primary', { datasetId: 'cpi' })], links: [] },
			{ id: 's2', status: 'current', citations: [cite('primary', { datasetId: 'cpi' })], links: [] },
			{ id: 'bg', status: 'current', citations: [cite('primary')], links: [] }
		],
		hubs: [{ id: 'q', kind: 'question' }],
		placements: [
			{ hubId: 'q', statementId: 's1', relation: 'answer', relevance: 1, topicId: 1 },
			{ hubId: 'q', statementId: 's2', relation: 'answer', relevance: 1, topicId: 1 },
			{ hubId: 'q', statementId: 'bg', relation: 'context', relevance: 0.3, topicId: null }
		],
		edges: []
	};
	const q = scoreEverything(input, rules).hubs.get('q')!.sides;
	// Two different facts don't confirm each other: the side is its best-supported statement.
	close(q.answer!.strength, 0.9);
	assert.equal(q.answer!.independentItems, 1);
	close(q.context!.strength, 0.27);
	assert.equal(q.context!.reason.code, 'indirect');
	assert.equal(q.overall!.band, 'strong');
	assert.equal(q.overall!.reason.params?.topicId, 1);
});

test('restating a statement does not double count it', () => {
	const input: Input = {
		statements: [
			{ id: 'orig', status: 'current', citations: [cite('primary')], links: [] },
			{ id: 'copy', status: 'current', citations: [cite('secondary')], links: [{ supporterId: 'orig', kind: 'restates', fit: 1 }] },
			{ id: 'copy2', status: 'current', citations: [], links: [{ supporterId: 'copy', kind: 'restates', fit: 1 }] }
		],
		hubs: [{ id: 'q', kind: 'question' }],
		placements: ['orig', 'copy', 'copy2'].map((id) => ({ hubId: 'q', statementId: id, relation: 'answer' as const, relevance: 1, topicId: null })),
		edges: []
	};
	const answer = scoreEverything(input, rules).hubs.get('q')!.sides.answer!;
	assert.equal(answer.independentItems, 1);
	close(answer.strength, 0.9);
});

test('a hub linked as context counts on the context side only', () => {
	const input: Input = {
		statements: [{ id: 's', status: 'current', citations: [cite('primary')], links: [] }],
		hubs: [{ id: 'q', kind: 'question' }, { id: 'bg', kind: 'question' }],
		placements: [{ hubId: 'bg', statementId: 's', relation: 'answer', relevance: 1, topicId: null }],
		edges: [{ parentId: 'q', childId: 'bg', relation: 'context', relevance: 0.6 }]
	};
	const q = scoreEverything(input, rules).hubs.get('q')!.sides;
	close(q.context!.strength, 0.54);
	assert.equal(q.answer!.band, 'none');
	assert.equal(q.overall!.band, 'none');
});

test('a question is only as well covered as its weakest part', () => {
	const input: Input = {
		statements: [
			{ id: 'good', status: 'current', citations: [cite('primary')], links: [] },
			{ id: 'thin', status: 'current', citations: [cite('commentary')], links: [] }
		],
		hubs: [{ id: 'q', kind: 'question' }, { id: 'p1', kind: 'question' }, { id: 'p2', kind: 'question' }],
		placements: [
			{ hubId: 'p1', statementId: 'good', relation: 'answer', relevance: 1, topicId: null },
			{ hubId: 'p2', statementId: 'thin', relation: 'answer', relevance: 1, topicId: null }
		],
		edges: [
			{ parentId: 'q', childId: 'p1', relation: 'part', relevance: 1 },
			{ parentId: 'q', childId: 'p2', relation: 'part', relevance: 1 }
		]
	};
	const overall = scoreEverything(input, rules).hubs.get('q')!.sides.overall!;
	assert.equal(overall.band, 'weak');
	assert.equal(overall.reason.params?.partId, 'p2');
	assert.equal(overall.reason.code, 'tier_cap');
});

test('a child claim counts less when it is well challenged', () => {
	const input: Input = {
		statements: [
			{ id: 'for', status: 'current', citations: [cite('primary')], links: [] },
			{ id: 'against', status: 'current', citations: [cite('secondary')], links: [] }
		],
		hubs: [{ id: 'parent', kind: 'claim' }, { id: 'child', kind: 'claim' }],
		placements: [
			{ hubId: 'child', statementId: 'for', relation: 'supports', relevance: 1, topicId: null },
			{ hubId: 'child', statementId: 'against', relation: 'challenges', relevance: 1, topicId: null }
		],
		edges: [{ parentId: 'parent', childId: 'child', relation: 'supports', relevance: 1 }]
	};
	close(scoreEverything(input, rules).hubs.get('parent')!.sides.supports!.strength, 0.9 * (1 - 0.6));
});

test('reason codes, first match wins', () => {
	const code = (c: Citation[], status: Input['statements'][0]['status'] = 'current') => one(c, status).reason.code;
	assert.equal(scoreEverything({ statements: [], hubs: [{ id: 'q', kind: 'question' }], placements: [], edges: [] }, rules)
		.hubs.get('q')!.sides.answer!.reason.code, 'empty');
	assert.equal(code([cite('primary')], 'disputed'), 'disputed');
	assert.equal(code([cite('secondary')]), 'tier_cap');
	assert.equal(code([cite('primary', { fit: null })]), 'unchecked');
	assert.equal(code([cite('primary')], 'provisional'), 'provisional');
	assert.equal(code([cite('primary')]), 'strong');
	// Checked and found not to support it: fit 0.
	assert.equal(code([cite('primary', { fit: 0 })]), 'unsupported');
	// Unchecked but already Strong: nothing to blame on the check.
	assert.equal(code([cite('primary', { fit: null }), cite('peer_reviewed', { fit: null }), cite('primary', { fit: null })]), 'strong');
});

test('many unchecked facts do not add up to Strong', () => {
	const input: Input = {
		statements: Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, status: 'current' as const, citations: [cite('primary', { fit: null })], links: [] })),
		hubs: [{ id: 'q', kind: 'question' }],
		placements: Array.from({ length: 6 }, (_, i) => ({ hubId: 'q', statementId: `s${i}`, relation: 'answer' as const, relevance: 1, topicId: 1 })),
		edges: []
	};
	const answer = scoreEverything(input, rules).hubs.get('q')!.sides.answer!;
	assert.equal(answer.band, 'moderate');
	assert.equal(answer.reason.code, 'unchecked');
});

test('reason sentences read plainly', () => {
	assert.equal(reasonSentence({ code: 'tier_cap', params: { tier: 'secondary' } }), 'So far only news and analysis, no original data or studies.');
	assert.equal(reasonSentence({ code: 'unchecked', params: { tier: 'primary' } }), 'The strongest evidence is an official record, but nobody has checked yet that it says this.');
	assert.equal(reasonSentence({ code: 'strong', params: { tier: 'peer_reviewed', n: 3 } }), 'Backed by a peer-reviewed study, plus 2 other independent sources.');
});
