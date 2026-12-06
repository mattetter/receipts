// Everything the statement page shows: the statement, its sources with their checks,
// what it's built from or used to build, and which hubs use it.
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from './db/index.ts';
import * as t from './db/schema.ts';
import { loadRules } from './scoring.ts';
import { bandOf, type Reason } from '../scoring/score.ts';
import { reasonSentence } from '../scoring/reasons.ts';
import { SOURCE_LABEL } from '../sources/recognize.ts';
import { VERDICT_LABEL } from './citations.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RELEVANCE_WORD = (r: number) => (r >= 0.8 ? 'directly' : r >= 0.45 ? 'partly' : 'background');
const SIDE_WORD: Record<string, string> = { answer: 'Answer', context: 'Context', supports: 'Supports', challenges: 'Challenges' };

export async function getStatementPage(id: string, viewerId: string | null) {
	if (!UUID.test(id)) return null;
	const [st] = await db
		.select({
			id: t.statements.id,
			text: t.statements.text,
			status: t.statements.status,
			measureSeries: t.statements.measureSeries,
			measureStart: t.statements.measureStart,
			measureEnd: t.statements.measureEnd,
			createdAt: t.statements.createdAt,
			author: t.users.displayName,
			credibility: t.statementScores.credibility,
			reasonCode: t.statementScores.reasonCode,
			reasonParams: t.statementScores.reasonParams
		})
		.from(t.statements)
		.innerJoin(t.users, eq(t.users.id, t.statements.createdBy))
		.leftJoin(t.statementScores, eq(t.statementScores.statementId, t.statements.id))
		.where(eq(t.statements.id, id));
	if (!st) return null;
	const rules = await loadRules(db);

	const adder = alias(t.users, 'adder');
	const citations = await db
		.select({
			id: t.statementSources.id,
			quote: t.statementSources.quote,
			fit: t.statementSources.fit,
			createdAt: t.statementSources.createdAt,
			createdBy: t.statementSources.createdBy,
			addedBy: adder.displayName,
			url: t.sources.url,
			title: t.sources.title,
			publisher: t.sources.publisher,
			tier: t.sources.tier,
			dataset: t.datasets.name
		})
		.from(t.statementSources)
		.innerJoin(t.sources, eq(t.sources.id, t.statementSources.sourceId))
		.innerJoin(adder, eq(adder.id, t.statementSources.createdBy))
		.leftJoin(t.datasets, eq(t.datasets.id, t.statementSources.datasetId))
		.where(and(eq(t.statementSources.statementId, id), isNull(t.statementSources.removedAt)))
		.orderBy(asc(t.statementSources.createdAt));

	const checks = citations.length
		? await db
				.select({
					citationId: t.citationChecks.statementSourceId,
					userId: t.citationChecks.userId,
					by: t.users.displayName,
					verdict: t.citationChecks.verdict,
					note: t.citationChecks.note,
					at: t.citationChecks.updatedAt
				})
				.from(t.citationChecks)
				.innerJoin(t.users, eq(t.users.id, t.citationChecks.userId))
				.where(inArray(t.citationChecks.statementSourceId, citations.map((c) => c.id)))
				.orderBy(asc(t.citationChecks.updatedAt))
		: [];

	// Statements this one is built from, and statements built from it.
	const builtFrom = await db
		.select({ id: t.statements.id, text: t.statements.text, kind: t.statementLinks.kind })
		.from(t.statementLinks)
		.innerJoin(t.statements, eq(t.statements.id, t.statementLinks.supporterStatementId))
		.where(and(eq(t.statementLinks.statementId, id), isNull(t.statementLinks.removedAt)));
	const usedToBuild = await db
		.select({ id: t.statements.id, text: t.statements.text, kind: t.statementLinks.kind })
		.from(t.statementLinks)
		.innerJoin(t.statements, eq(t.statements.id, t.statementLinks.statementId))
		.where(and(eq(t.statementLinks.supporterStatementId, id), isNull(t.statementLinks.removedAt)));

	const usedOn = await db
		.select({ slug: t.hubs.slug, text: t.hubs.text, kind: t.hubs.kind, relation: t.hubStatements.relation, relevance: t.hubStatements.relevance })
		.from(t.hubStatements)
		.innerJoin(t.hubs, eq(t.hubs.id, t.hubStatements.hubId))
		.where(and(eq(t.hubStatements.statementId, id), isNull(t.hubStatements.removedAt), eq(t.hubs.state, 'active')));

	const credibility = Number(st.credibility ?? 0);
	return {
		statement: {
			id: st.id,
			text: st.text,
			status: st.status,
			band: bandOf(credibility, rules),
			reason: st.reasonCode ? reasonSentence({ code: st.reasonCode, params: st.reasonParams } as Reason) : '',
			measure: st.measureSeries ? [st.measureSeries, st.measureStart && st.measureEnd ? `${st.measureStart.slice(0, 7)} to ${st.measureEnd.slice(0, 7)}` : null].filter(Boolean).join(' · ') : null,
			hasNumber: /\d/.test(st.text),
			createdAt: st.createdAt,
			author: st.author
		},
		citations: citations.map((c) => {
			const mine = checks.filter((k) => k.citationId === c.id);
			return {
				id: c.id,
				label: SOURCE_LABEL[c.tier],
				tier: c.tier,
				name: [c.publisher, c.title].filter(Boolean).join(': ') || c.url,
				url: c.url,
				quote: c.quote,
				dataset: c.dataset,
				addedBy: c.addedBy,
				addedAt: c.createdAt,
				fit: c.fit === null ? null : Number(c.fit),
				checks: mine.map((k) => ({ by: k.by, verdict: VERDICT_LABEL[k.verdict], note: k.note, at: k.at })),
				// Who may check it: anyone signed in except the person who added it.
				canCheck: viewerId !== null && viewerId !== c.createdBy,
				ownCheck: mine.find((k) => k.userId === viewerId)?.verdict ?? null
			};
		}),
		builtFrom,
		usedToBuild,
		usedOn: usedOn.map((u) => ({ ...u, label: `${SIDE_WORD[u.relation]} · ${RELEVANCE_WORD(Number(u.relevance))}` })),
		datasets: await db.select({ id: t.datasets.id, name: t.datasets.name }).from(t.datasets).orderBy(t.datasets.name)
	};
}
